# Tasks: m1-live-tab-subtitles

> **Micro-Phasing Rules & Phase Delta Protocol**:
> 1. Limit each phase to 2–3 code files.
> 2. Generate a Delta Preview before writing files for each phase and wait for user approval.
> 3. Run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `npx speckit-ai hygiene` after every phase.

## Phase 1: Setup & Core Engine
- [x] Scaffold MV3 config (`public/manifest.json`, `public/pcm-passthrough.worklet.js`, real PNG icons 16/48/128, 2-pass `scripts/build.mjs`, `eslint.config.mjs`, `.dependency-cruiser.cjs`).
- [x] Implement pure domain modules (`src/domain/tinyasr.types.ts`, `src/domain/pcm-resampler.ts`, `src/domain/transcript.store.ts`).
- [x] Implement TinyASR WASM engine (`src/engine/tinyasr-wasm.bridge.ts`, `src/engine/asset-cache.ts`, `src/engine/tinyasr.worker.ts`).

## Phase 2: Background & Offscreen Audio Pipeline
- [x] Create `src/extension/background.ts` (service worker coordinating `tabCapture`, `offscreen` lifecycle, on-demand `content-overlay.js` injection, settings storage, and tab-close cleanup).
- [x] Create `offscreen.html` and `src/extension/offscreen.ts` (captures tab audio, preserves speaker playback via `audioContext.destination`, streams PCM to `tinyasr-worker.js`, and relays subtitle/status events).

## Phase 3: Shadow DOM Overlay & Popup UI
- [x] Create `src/extension/content-overlay.ts` (idempotent Shadow DOM overlay with dragging, fullscreen re-mounting, font-size updates, WCAG contrast, and `prefers-reduced-motion`).
- [x] Create `popup.html`, `src/ui/popup/popup.css`, and `src/ui/popup/popup.ts` following `design-system/tinysub/MASTER.md` and `web-design-guidelines` (SVG icons, plain `"Đang tải…"` copy, accessible controls).

## Phase 4: Tests & Build Verification
- [x] Create unit tests `src/domain/__tests__/transcript-and-pcm.spec.ts` and `src/engine/__tests__/tinyasr-wasm.bridge.spec.ts`.
- [x] Run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `npx speckit-ai hygiene`, then complete `review.md` and `npx speckit-ai done`.
