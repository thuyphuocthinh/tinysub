# Spec: m1-live-tab-subtitles

> **Decisions**:
> **Contracts**:

## Overview

Milestone 1 xây dựng bản MVP của Chrome Extension **TinySub** cho phép bật phụ đề trực tiếp (Live Subtitles) trên bất kỳ tab trình duyệt nào chạy hoàn toàn cục bộ bằng **TinyASR WebAssembly** (single-thread SIMD128/Relaxed SIMD). Người dùng mở popup tinh gọn (không dùng form control raw), chọn ngôn ngữ nguồn, cỡ chữ và kiểu nền để xem phụ đề nổi bám chính xác theo khung `<video>` trong Shadow DOM mà vẫn nghe tiếng bình thường của video.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a viewer watching an uncaptioned video on YouTube or an online course with a sidebar, I want the subtitle box centered strictly within the active `<video>` bounds so that subtitles never drift onto the recommended-video sidebar.
- As a fullscreen viewer, I want crisp sentence-aware subtitles with selectable backdrop styles (`glass`, `solid`, `outline`), pointer dragging, and a quick hover reset button.
- As a user opening the TinySub popup, I want refined custom controls (searchable language popover, segmented size & backdrop pills) with clean Light/Dark neutral surfaces instead of raw browser `<select>`/`<input type="range">` controls.

## Acceptance Criteria

### AC-1: Strict Unidirectional Architecture & MV3 Build Output
Given the standalone project at `tiny-sub-extension/`
When running `pnpm arch`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`
Then `src/domain -> src/engine -> src/extension | src/ui` has zero violations, zero `any`/`@ts-ignore`/`!`, `dist/manifest.json` declares MV3 with `wasm-unsafe-eval` and real 16/48/128 PNG icons, and `dist/content-overlay.js` compiles as a self-contained IIFE injectable via `chrome.scripting.executeScript`.

### AC-2: On-Demand TinyASR WASM Engine & Cache API Persistence
Given the offscreen worker receives `OFFSCREEN_START` with a language code (`en`, `vi`, `ja`, `ko`, `zh-Hans`, etc.)
When runtime WASM/VAD or language pack bytes are not yet cached in `tinysub-assets-v1`
Then `asset-cache.ts` prefers `tinyasr-relaxed.wasm` (falling back to `tinyasr.wasm`) and fetches models with dual-CDN fallback (Hugging Face ↔ GitHub Pages), stores them in Cache API for offline reuse, and `TinyAsrWasmBridge` initializes and decodes with zero leaked linear-memory allocations.

### AC-3: Tab Audio Capture Without Muting Speakers & Clean Teardown
Given the user clicks Start in the popup on a normal web tab (`http://` or `https://`)
When `background.ts` creates/reuses the offscreen document and passes a `chrome.tabCapture` `streamId`
Then `offscreen.ts` captures tab audio, connects `MediaStreamAudioSourceNode` directly to `audioContext.destination` so tab playback audio remains audible, streams raw PCM frames via static `pcm-passthrough.worklet.js` to `tinyasr-worker.js`, and stops all tracks/AudioContext/sessions cleanly when the user clicks Stop or closes/navigates the captured tab.

### AC-4: Video-Anchored Shadow DOM Overlay, Sentence-Aware Wrapping & Backdrop Styles
Given live subtitle events arrive at `content-overlay.ts`
When the page contains an active `<video>` (normal or fullscreen) or audio-only content
Then:
- The overlay shows one sentence (or one page of a long sentence) at a time, max 2 lines, as defined in `m6-readable-live-captions`.
- The Shadow DOM overlay anchors horizontally to the active `<video>` bounding-box center and clamps `max-width` within the video frame (updating via `ResizeObserver`, `scroll`, `resize`, and `fullscreenchange`, with viewport fallback when no `<video>` exists).
- The overlay supports 3 backdrop styles (`glass`, `solid`, `outline`), pointer dragging with a subtle hover reset-position button, `aria-live="polite"` on status text only (never on streaming subtitles), WCAG >= 4.5:1 contrast, and clean hiding on `OVERLAY_HIDE`.

### AC-5: Refined Custom Popup UI (Zero Raw Select/Range) & Clean Icon States
Given a user opens `popup.html`
When choosing language, font size, or backdrop style and toggling subtitles
Then:
- The popup uses a refined Neutral Slate + Teal Light/Dark theme with zero raw `<select>` or `<input type="range">` controls: a keyboard-accessible custom language picker (search + Arrow/Enter/Escape + checkmark), segmented pill buttons for font size (`16` / `20` / `24` / `28`) and backdrop style (`glass` / `solid` / `outline`).
- Exactly one icon (Play OR Stop) renders on the primary action button (`[hidden] { display: none !important; }`), loading displays plain `"Đang tải…"` copy with zero technical jargon, and all settings persist in `chrome.storage.local`.

### AC-6: Quiet Audio Stays Readable
Given the captured speech is quieter than about -30 dBFS (a quiet recording or a low player volume)
When audio is prepared for language detection and live recognition
Then only the copy sent to the recogniser is raised towards -30 dBFS, by at most 40 dB and no faster than 20 dB per second, drops at once when the speech gets louder, and is left untouched at normal volume or when it is quieter than -80 dBFS; what the user hears never changes.

## Technical Constraints

- Extension UI surfaces (`src/ui/` — Popup and future M2–M4 Side Panel) use **React 19 + Tailwind CSS v4 + Lucide** with reusable primitives under `src/ui/components/` (`Select`, `SegmentedGroup`, `Button`, `InlineAlert`); ESLint bans raw `<select>` and `<input type="range">` outside `src/ui/components/**`.
- Injected content script (`src/extension/content-overlay.ts`), Service Worker, Offscreen, and WASM Worker remain **zero-React Vanilla TypeScript** (enforced by `.dependency-cruiser.cjs`); zero `.wasm`/`.tzf.gz` binaries committed to Git.
- Must follow `.agents/skills/chrome-extensions/SKILL.md`, `ui-ux-pro-max`, `web-design-guidelines`, `clean-typescript`, and `code-hygiene`.
- Must pass `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `npx speckit-ai hygiene` (0 errors, 0 warnings; files `<= 350` lines, functions `<= 60` lines).

## Out of Scope

- Side Panel transcript history, Click-to-Seek, `Alt+B` bookmarks, and `.srt`/`.vtt`/`.md` export (deferred to M2).
- On-device bilingual translation (`Translator` API) and `tinylid` auto language detection (deferred to M3).
- Drag-and-drop offline File-to-SRT Studio (deferred to M4).

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m1-live-tab-subtitles · Người xem video, bài giảng hoặc cuộc họp trực tuyến trên Chrome/Edge cần phụ đề tự động theo thời gian thực chạy cục bộ hoàn toàn trên thiết bị (miễn phí, không gửi âm thanh lên đám mây, nhẹ RAM/CPU không cần WebGPU) và hoạt động ổn định cả ở chế độ toàn màn hình. · review: code, test · chi tiết: .history/2026-12-31-m1-live-tab-subtitles
- 2026-12-31 · m1-ui-polish-and-video-anchor · Qua kiểm thử thực tế trên YouTube, bản M1 đầu tiên gặp 4 vấn đề UI/UX rõ rệt: · review: code, test · chi tiết: .history/2026-12-31-m1-ui-polish-and-video-anchor
- 2026-12-31 · m5-ux-reliability · Rà soát giao diện ngày 2026-12-31 (chụp 9 trạng thái Popup/Side Panel, đo Overlay bằng dữ liệu giả lập, đọc code) cho... · review: code, test · chi tiết: .history/2026-12-31-m5-ux-reliability
- 2026-12-31 · m6-readable-live-captions · Người dùng thử ngày 2026-12-31 góp ý: các câu thoại dính vào nhau, chữ đang hiện bị sửa liên tục, câu cũ và câu mới đ... · review: code, test · chi tiết: .history/2026-12-31-m6-readable-live-captions
- 2027-01-01 · hear-quiet-videos · Khi video nhỏ tiếng hoặc người dùng vặn nhỏ âm lượng của video, bộ nhận diện bỏ mất lời. Giảm âm lượng 10 lần làm lỗi... · review: code, test · chi tiết: .history/2027-01-01-hear-quiet-videos
