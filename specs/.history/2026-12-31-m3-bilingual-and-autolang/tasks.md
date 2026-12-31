# Tasks: m3-bilingual-and-autolang

## Phase 1: Setup & Domain Policy (`src/domain/`)
- [x] Extend `src/domain/tinyasr.types.ts` with `TinyAsrInputLanguage`, `TranslationTargetLanguage`, `TranslationState`, `tinylid` asset URLs, and bilingual/LID runtime & worker contracts. `[Phục vụ AC-1, AC-2, AC-3]`
- [x] Create `src/domain/translation-policy.ts` and extend `src/domain/cue-builder.ts` + `src/domain/subtitle-exporter.ts` for bilingual cue merging & `.srt`/`.vtt`/`.md` exports. `[Phục vụ AC-1, AC-4]`

## Phase 2: Engine (`tinylid` WASM Bridge & Chrome Built-in `Translator` Service)
- [x] Create `src/engine/tinylid-wasm.bridge.ts` & `src/engine/lid-audio-buffer.ts`, extend `src/engine/asset-cache.ts` (`loadLidModelBuffer`), and extend `src/engine/tinyasr-wasm.bridge.ts` (`TinyAsrWorkerController` auto-detect buffering + PCM replay). `[Phục vụ AC-2]`
- [x] Create `src/engine/translator.service.ts` wrapping standard `globalThis.Translator` with availability checks, gesture-safe preparation, LRU translation cache, and `destroy()` teardown. `[Phục vụ AC-3]`

## Phase 3: Extension Plumbing & Bilingual UI (Popup + Side Panel + Overlay)
- [x] Update `src/extension/session-store.ts`, `offscreen.ts`, `background.ts`, `content-overlay.ts`, and `overlay-styles.ts` (plus `live-translator.ts` & `offscreen-audio.ts`) for auto language detection, live/cue translation, and bilingual Shadow DOM overlay rendering. `[Phục vụ AC-2, AC-3, AC-4]`
- [x] Update Popup (`use-popup-session.ts`, `popup-app.tsx`) and Side Panel (`use-sidepanel-transcript.ts`, `cue-card.tsx`, `sidepanel-app.tsx`) using shared `src/ui/components/` only, covering Loading, Empty, Success (bilingual + detected language badge), Needs-Download (one-click gesture button), and Error/Unavailable states. `[Phục vụ AC-3, AC-4, AC-5]`

## Phase 4: Tests & Verification
- [x] Design `specs/active/m3-bilingual-and-autolang/test-cases.md` covering positive, negative, boundary, and UI states. `[Phục vụ AC-1, AC-2, AC-3, AC-4, AC-5]`
- [x] Implement `src/domain/__tests__/translation-policy.spec.ts` and `src/engine/__tests__/tinylid-and-translator.spec.ts`, run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, write `review.md`, and close with `npx speckit-ai done`. `[Phục vụ AC-1, AC-2, AC-3, AC-4, AC-5]`
