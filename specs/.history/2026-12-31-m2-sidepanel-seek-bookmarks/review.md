# Review: m2-sidepanel-seek-bookmarks

## 5a. Code Review

- **Architecture & Strict Boundaries (`pnpm arch`):** 37 modules, 93 dependencies, 0 violations. Pure domain modules (`src/domain/cue-builder.ts`, `src/domain/subtitle-exporter.ts`) have zero Chrome API or React imports. `src/extension/` (`session-store.ts`, `overlay-media.ts`, `content-overlay.ts`, `background.ts`, `offscreen.ts`) stays strictly zero-React, keeping `dist/content-overlay.js` at 10.56 kB pure IIFE.
- **Shared UI Primitives & ESLint Enforcement:** Extracted `SearchInput`, `StatusPill`, and `EmptyState`, extended `Button` (`soft`, `plain`, `none`), refactored `SelectPopover` & `PopupApp` to reuse them, and enforced `no-restricted-syntax` in `eslint.config.mjs` banning ALL raw `<button>`, `<input>`, and `<select>` outside `src/ui/components/**`.
- **MV3 Compliance & Reliability:**
  - `manifest.json` requests only `"sidePanel"` (no `"tabs"`, `"downloads"`, or `"<all_urls>"`) and declares `side_panel.default_path` + `commands` (`Alt+B`).
  - `PopupApp` opens Side Panel via `chrome.sidePanel.open({ windowId })` synchronously in the click handler (zero `await` before open).
  - `session-store.ts` serializes `chrome.storage.session` mutations via a promise queue (`enqueue`) so rapid consecutive TinyASR commits never race or drop cues, and Side Panel subscribes reactively via `chrome.storage.onChanged`.
  - `Alt+B` shortcut and Click-to-Seek show non-intrusive Shadow DOM toast confirmations (`OVERLAY_TOAST`).
- **Clean Code & Hygiene:** Zero `any`, `@ts-ignore`, `eslint-disable`, `!`, nested/multiline ternaries, or silent catches; `npx speckit-ai hygiene` passed with 0 errors and 0 warnings across all files (all files ≤ 350 lines, all functions ≤ 60 lines).

## 5b. Test Review

- Test scenarios designed upfront in `specs/active/m2-sidepanel-seek-bookmarks/test-cases.md` (`TC-01` → `TC-09`).
- `pnpm test` (`vitest run`): 3 test files / 13 tests passed (`cue-and-exporter.spec.ts` 6 tests, `transcript-and-pcm.spec.ts` 4 tests, `tinyasr-wasm.bridge.spec.ts` 3 tests).
- Verified positive, negative, and boundary paths: empty/partial ignores, word timing & fallback estimation, sentence merging vs terminal punctuation/gap/backward seek, bookmark toggling/idempotency, invalid timestamp clamping, 42×2 SRT/VTT splitting + long unbreakable token wrapping, and Markdown bookmark filtering.

## 5e. Summary & Requirements Traceability Matrix

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | MV3 Side Panel declaration, synchronous `chrome.sidePanel.open({ windowId })` in Popup, `Alt+B` command, clean Vite Pass 1/2 build | `manifest.json`, `scripts/build.mjs`, `popup-app.tsx`, `pnpm arch`, `pnpm build` | Pass | `dist/sidepanel.html` + `sidepanel.js` (13.23 kB) emitted; `content-overlay.js` remains 10.56 kB zero-React IIFE |
| AC-2 | Sentence-merged timestamped cues via `OVERLAY_GET_VIDEO_TIME` + serialized `chrome.storage.session` persistence | `cue-builder.ts`, `session-store.ts`, `background.ts`, `TC-01`..`TC-04` | Pass | Merges short fragments ≤ 110 chars, preserves earliest `startSec`, falls back gracefully when non-seekable |
| AC-3 | Click-to-Seek (`SEEK_TAB_VIDEO` → `OVERLAY_SEEK`) & `Alt+B` bookmark shortcut with Shadow DOM toast feedback | `background.ts`, `content-overlay.ts`, `cue-card.tsx`, `TC-05` | Pass | Shows `"Tua tới MM:SS"` and `"Đã ghim câu phụ đề"` toasts in Shadow DOM; inline error if tab unavailable |
| AC-4 | Pure offline `.srt` / `.vtt` (≤ 42 chars/line, max 2 lines/cue) and `.md` exporters | `subtitle-exporter.ts`, `export-bar.tsx`, `TC-06`..`TC-08` | Pass | Client-side `Blob` download requires zero `downloads` permission; 42×2 splitting verified by Vitest |
| AC-5 | Side Panel UI completeness (Loading, Empty [3 variants], Success, Error), shared UI primitives only, 0 hygiene warnings | `sidepanel-app.tsx`, `src/ui/components/*`, `eslint.config.mjs`, `TC-09` | Pass | ESLint bans raw `<button>`/`<input>`/`<select>` outside `src/ui/components/**`; hygiene 0 warnings |

### Lessons Learned

- Serialize `chrome.storage.session` read-modify-write updates through a tiny promise queue (`enqueue`) in `session-store.ts` so rapid back-to-back ASR commits cannot clobber each other.
- Enforce `no-restricted-syntax` in ESLint banning raw `<button>`, `<input>`, and `<select>` outside `src/ui/components/**` so shared primitives (`Button`, `SearchInput`, `Select`, `SegmentedGroup`, `StatusPill`, `EmptyState`) are guaranteed to be reused across Popup, Side Panel, and future surfaces.
- Pass active tab `title` from Popup's `chrome.tabs.query` in `START_TAB_SUBTITLES` and export files via client-side `Blob` URLs to keep MV3 manifest permissions minimal (no `"tabs"`, `"downloads"`, or `"<all_urls>"`).
- Pre-query `windowId` on Popup mount so `chrome.sidePanel.open({ windowId })` executes synchronously inside the click handler without losing the transient MV3 user gesture.
