# Plan: m2-sidepanel-seek-bookmarks

## Approach

Build M2 strictly along TinySub's unidirectional architecture (`src/domain -> src/engine -> src/extension | src/ui`) while reusing the React 19 + Tailwind CSS v4 component library established in M1:

1. **Pure Domain First (`src/domain/`):** Separate cue merging (`cue-builder.ts`) and `.srt`/`.vtt`/`.md` formatting & 42×2 line-wrapping (`subtitle-exporter.ts`) into pure TypeScript modules with full Vitest coverage.
2. **Session-Backed Service Worker + Media Bridge (`src/extension/`):** Store session cues in `chrome.storage.session` (via `session-store.ts`) so transcripts survive MV3 Service Worker idle restarts and stream reactively to Side Panel via `chrome.storage.onChanged`. Query `video.currentTime` and execute `OVERLAY_SEEK` / `OVERLAY_TOAST` through the already-injected Shadow DOM `content-overlay.ts` without needing broad `tabs` or `<all_urls>` permissions.
3. **Side Panel + Popup Trigger (`src/ui/`):** Add a synchronous user-gesture `chrome.sidePanel.open({ windowId })` trigger button in Popup and build a focused Side Panel (`sidepanel.html` + `src/ui/sidepanel/`) reusing `tokens.css`, `Button`, `SegmentedGroup`, and `InlineAlert`.

## New Files

- `src/domain/cue-builder.ts` — Pure helpers for extracting committed chunks from `TinyAsrStreamEvent[]`, merging short fragments into sentence cues, and toggling/bookmarking cues.
- `src/domain/subtitle-exporter.ts` — Pure `.srt` / `.vtt` (≤ 42 chars/line, max 2 lines/cue) and `.md` exporters + timestamp formatters (`MM:SS`, `HH:MM:SS,mmm`, `HH:MM:SS.mmm`).
- `src/domain/__tests__/cue-and-exporter.spec.ts` — Unit tests covering cue merging, bookmarks, 42×2 line-wrap splitting, `.srt`, `.vtt`, and `.md` output.
- `src/extension/session-store.ts` — Typed `chrome.storage.session` persistence helpers for `SessionTranscriptRecord`.
- `sidepanel.html` — MV3 Side Panel HTML entry.
- `src/ui/sidepanel/main.tsx` — React entry mounting `<SidePanelApp />` with `tokens.css`.
- `src/ui/sidepanel/use-sidepanel-transcript.ts` — Hook subscribing to `chrome.storage.session` (`onChanged`), live preview messages, status sync, seek/bookmark/clear actions.
- `src/ui/sidepanel/cue-card.tsx` — Individual timestamped cue item with Click-to-Seek and Bookmark toggle.
- `src/ui/sidepanel/export-bar.tsx` — Offline `.SRT` / `.VTT` / `.MD` download bar using `Blob` URLs.
- `src/ui/sidepanel/sidepanel-app.tsx` — Main Side Panel layout with search, All/Bookmarks filter, auto-scroll, and all 4 UI states (Loading, Empty, Success, Error).

## Modified Files

- `public/manifest.json` — Add `"sidePanel"` permission, `"side_panel"` path, and `"commands"` (`Alt+B`).
- `scripts/build.mjs` — Add `sidepanel.html` to Vite Pass 1 rollup inputs (Pass 2 `content-overlay.js` stays zero-React IIFE).
- `src/domain/tinyasr.types.ts` — Add `TranscriptCue`, `SessionTranscriptRecord`, `CommittedSpeechChunk`, `VideoTimeSnapshot`, and new `RuntimeMessage` variants (`SEEK_TAB_VIDEO`, `TOGGLE_CUE_BOOKMARK`, `CLEAR_TRANSCRIPT`, `OVERLAY_GET_VIDEO_TIME`, `OVERLAY_SEEK`, `OVERLAY_TOAST`, `SIDEPANEL_LIVE_PREVIEW`).
- `src/extension/offscreen.ts` — Emit extracted `committedChunk` alongside `SubtitleDisplayPayload` in `OFFSCREEN_SUBTITLE`.
- `src/extension/background.ts` — Persist cues via `session-store.ts`, query `OVERLAY_GET_VIDEO_TIME`, handle `SEEK_TAB_VIDEO`, `TOGGLE_CUE_BOOKMARK`, `CLEAR_TRANSCRIPT`, and `chrome.commands.onCommand` (`Alt+B` + toast feedback).
- `src/extension/content-overlay.ts` & `src/extension/overlay-styles.ts` — Support `<video>`/`<audio>` time query (`OVERLAY_GET_VIDEO_TIME`), `OVERLAY_SEEK`, and brief Shadow DOM toast (`OVERLAY_TOAST`).
- `src/ui/popup/use-popup-session.ts` & `src/ui/popup/popup-app.tsx` — Track `activeWindowId` and `activeTabTitle`, pass tab title on start, and add `"Mở lịch sử & ghi chú"` button calling `chrome.sidePanel.open({ windowId })`.

## Dependencies

- None (reuses existing React 19, Tailwind CSS v4, Lucide icons, Vitest, Vite 6).

## Risks & Mitigations

1. **User-gesture loss when opening Side Panel from Popup:** Calling `await` before `chrome.sidePanel.open()` invalidates the user gesture. *Mitigation:* Pre-fetch `windowId` during `usePopupSession` mount and invoke `chrome.sidePanel.open({ windowId })` synchronously in the button `onClick` handler.
2. **Desynchronized timestamps after user scrubs YouTube timeline:** TinyASR's internal word clock tracks capture duration, not `video.currentTime`. *Mitigation:* Query live `media.currentTime` from `content-overlay.ts` on each committed chunk and compute `startSec = Math.max(0, currentTime - durationSec)`.
3. **File/function length creep in `background.ts` and `content-overlay.ts`:** *Mitigation:* Extract `src/extension/session-store.ts` and keep all modules strictly ≤ 350 lines and functions ≤ 60 lines (`speckit-ai hygiene` 0 warnings).
