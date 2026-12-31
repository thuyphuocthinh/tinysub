# Spec: m1-live-tab-subtitles

> **Decisions**:
> **Contracts**:

## Overview

Milestone 1 xây dựng bản MVP của Chrome Extension **TinySub** cho phép bật phụ đề trực tiếp (Live Subtitles) trên bất kỳ tab trình duyệt nào chạy hoàn toàn cục bộ bằng **TinyASR WebAssembly** (single-thread SIMD128/Relaxed SIMD). Người dùng mở popup, chọn ngôn ngữ nguồn và bấm Bật để xem phụ đề nổi trong Shadow DOM (kéo thả vị trí, tự bám chế độ toàn màn hình) mà vẫn nghe tiếng bình thường của video.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a viewer watching an uncaptioned video or online meeting, I want to click the TinySub extension icon, pick the spoken language, and start live on-device subtitles while keeping normal tab audio playback.
- As a fullscreen viewer, I want the subtitle overlay to stay visible above fullscreen videos, isolate its styling from the host page via Shadow DOM, and let me drag its vertical position or adjust font size.
- As a privacy-focused user on a modest laptop, I want speech recognition to run locally on CPU with cached models and show simple non-technical loading feedback without leaking WASM/MB jargon.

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

### AC-4: Shadow DOM Subtitle Overlay With Dragging & Fullscreen Continuity
Given live subtitle events arrive at `content-overlay.ts`
When the page plays normally or enters/exits HTML5 fullscreen (`fullscreenchange`)
Then the overlay mounts inside a closed/open Shadow DOM attached to `document.fullscreenElement ?? document.body`, renders committed text brightly and provisional tail text softly inside an `aria-live="polite"` container with WCAG >= 4.5:1 contrast, supports pointer dragging and font size updates without page CSS interference, and removes itself cleanly on `OVERLAY_HIDE`.

### AC-5: Accessible Popup UI Following Design System & Plain Copy
Given a user opens `popup.html`
When inspecting controls, starting/stopping subtitles, or encountering an unsupported page (`chrome://`)
Then the popup follows `design-system/tinysub/MASTER.md` tokens and Web Interface Guidelines (SVG icons only, visible `:focus-visible` rings, `prefers-reduced-motion`, explicit CSS transitions, `<label>` bindings), displays only plain non-technical status (`Đang tải…` / `Đang nghe…`) while loading or active, and persists selected language and font size in `chrome.storage.local`.

## Technical Constraints

- Vanilla TypeScript + pure CSS (no heavy frontend framework); zero `.wasm`/`.tzf.gz` binaries committed to Git.
- Must follow `.agents/skills/chrome-extensions/SKILL.md` (`async/await`, least-privilege `activeTab` + `scripting` instead of `<all_urls>`, static worklet file instead of inline Blob URL under extension CSP).
- Must pass `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `npx speckit-ai hygiene` (0 errors, 0 warnings; files `<= 350` lines, functions `<= 60` lines).

## Out of Scope

- Side Panel transcript history, Click-to-Seek, `Alt+B` bookmarks, and `.srt`/`.vtt`/`.md` export (deferred to M2).
- On-device bilingual translation (`Translator` API) and `tinylid` auto language detection (deferred to M3).
- Drag-and-drop offline File-to-SRT Studio (deferred to M4).

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
