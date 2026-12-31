# Tasks: m3-gemini-nano-translation

## Phase 1: Domain & Gemini Nano + Translator Fallback Engine
- [x] Add `TranslationEngine` to `src/domain/tinyasr.types.ts` and update `buildOverlayTranslationSource` in `src/domain/translation-policy.ts` to use committed text only. `[Phục vụ AC-3]`
- [x] Create `src/engine/gemini-nano-translator.ts` (`globalThis.LanguageModel`, `clone()` isolation, timeout & sanitization) and upgrade `src/engine/translator.service.ts` to prefer Gemini Nano with automatic Chrome `Translator` fallback. `[Phục vụ AC-3]`

## Phase 2: Extension & Side Panel Engine Indicator
- [x] Relay `translationEngine` through `live-translator.ts`, `offscreen.ts`, `background.ts`, `use-popup-session.ts`, `use-sidepanel-transcript.ts`, and display subtle `AI` indicator on Side Panel language chip when Gemini Nano is active. `[Phục vụ AC-3, AC-4]`

## Phase 3: Tests & Closure
- [x] Write `test-cases.md`, expand unit tests in `translation-policy.spec.ts` and `tinylid-and-translator.spec.ts` (committed-only overlay, Gemini Nano `clone()`/`destroy()`, fallback on error/unavailable), verify all gates with 0 warnings, write `review.md`, and run `npx speckit-ai done`. `[Phục vụ AC-3, AC-5]`
