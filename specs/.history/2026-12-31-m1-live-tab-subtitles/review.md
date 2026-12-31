# Review: m1-live-tab-subtitles

## 5a. Code Review

- **Architecture & Dependency Direction:** Enforced by `pnpm arch` (`src/domain -> src/engine -> src/extension | src/ui`, 0 violations). Zero direct imports between `extension/` and `ui/`; all cross-context messages use typed `RuntimeMessage` discriminated unions.
- **Chrome MV3 Best Practices (`chrome-extensions` skill):** Exact 16/48/128 PNG icons generated via `scripts/generate-icons.mjs`; `activeTab` + on-demand `chrome.scripting.executeScript` instead of `<all_urls>`; static `pcm-passthrough.worklet.js` loaded via `chrome.runtime.getURL`; `content-overlay.js` bundled as a self-contained IIFE; `audioContext.destination` passthrough prevents muting captured tabs.
- **UI & Accessibility (`ui-ux-pro-max` + `web-design-guidelines`):** Follows `design-system/tinysub/MASTER.md` tokens (`#0D9488`, `#DC2626`, dark/light), inline SVG icons (0 emojis), explicit CSS transitions, `:focus-visible`, `prefers-reduced-motion`, `tabular-nums`, Shadow DOM style isolation, and plain `"Đang tải…"` copy with zero technical jargon.
- **Clean TypeScript & Hygiene:** Zero `any`, `@ts-ignore`, `!`, nested/multiline ternaries, or `innerHTML`; `npx speckit-ai hygiene` passed with 0 errors and 0 warnings.

## 5b. Test Review

- **`transcript-and-pcm.spec.ts`:** Verifies 48 kHz → 16 kHz resampling chunks/flush, invalid sample-rate guard, `partial`/`commit` stream reduction, bounded subtitle display window, and language pack resolution.
- **`tinyasr-wasm.bridge.spec.ts`:** Verifies WASM export guards, full `init -> model -> start -> audio -> stop` lifecycle with 0 leaked allocations and session cleanup, plus error propagation with guaranteed RAII deallocation.

## 5e. Summary

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | Strict Unidirectional Architecture & MV3 Build Output | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm build` | Pass | 0 arch/lint/TS errors; 2-pass Vite build produces MV3 `dist/` with IIFE `content-overlay.js` and real 16/48/128 icons. |
| AC-2 | On-Demand TinyASR WASM Engine & Cache API Persistence | `tinyasr-wasm.bridge.spec.ts`, `asset-cache.ts` | Pass | Prefers `tinyasr-relaxed.wasm`, dual-CDN fallback, Cache API `tinysub-assets-v1`, 0 leaked WASM allocations. |
| AC-3 | Tab Audio Capture Without Muting Speakers & Clean Teardown | `background.ts`, `offscreen.ts` | Pass | Connects `source` to `audioContext.destination` + `AudioWorkletNode`; cleans up on Stop and `tabs.onRemoved`. |
| AC-4 | Shadow DOM Subtitle Overlay With Dragging & Fullscreen Continuity | `content-overlay.ts` | Pass | Idempotent Shadow DOM singleton, pointer dragging clamped to viewport, `fullscreenchange` re-mounting, `aria-live="polite"`. |
| AC-5 | Accessible Popup UI Following Design System & Plain Copy | `popup.html`, `popup.css`, `popup.ts` | Pass | Matches `MASTER.md` tokens, SVG icons only, plain `"Đang tải…"` loading copy, persists language & font size in `chrome.storage.local`. |

### Lessons Learned

- Always compile MV3 `content-overlay.ts` in a dedicated IIFE pass (`scripts/build.mjs`) so `chrome.scripting.executeScript` never hits ESM chunk-import failures on arbitrary websites.
- Always wrap `chrome.tabCapture.getMediaStreamId` in a typed Promise helper checking `chrome.runtime.lastError` to satisfy `@types/chrome` strict typing cleanly without `any`.
- On `SVGSVGElement`, use `toggleAttribute('hidden', flag)` instead of `.hidden` to keep strict DOM typings error-free.
