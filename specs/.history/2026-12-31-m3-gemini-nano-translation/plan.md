# Plan: m3-gemini-nano-translation

## Approach

1. **Committed-Only Overlay Source (`src/domain/`):**
   - Update `buildOverlayTranslationSource(committedLine)` in `src/domain/translation-policy.ts` to translate finalized `committedLine` only (ignoring unstable tentative `liveLine` to eliminate ASR homophone mistranslations).
   - Add `TranslationEngine = 'nano' | 'translator' | 'none'` to `src/domain/tinyasr.types.ts` (`TabSessionSnapshot` & `OFFSCREEN_STATUS`).
2. **Gemini Nano Primary + Chrome Translator Fallback (`src/engine/`):**
   - Create `src/engine/gemini-nano-translator.ts` wrapping standard `globalThis.LanguageModel` (`availability`, `create` with subtitle-specific system prompt, `clone()` per prompt + `destroy()`, serialized queue, 4.5s timeout, quote/preamble sanitization).
   - Update `src/engine/translator.service.ts` so `prepareTranslationPack()` triggers download for both `LanguageModel` (if downloadable) and `Translator` fallback inside the user click gesture, and `OnDeviceTranslatorService` configures Gemini Nano first with seamless per-call fallback to `Translator` (`getActiveEngine()`).
3. **Extension & Side Panel Indicator (`src/extension/`, `src/ui/`):**
   - Relay `translationEngine` from `LiveSubtitleTranslator` → `offscreen.ts` → `background.ts` → Side Panel header chip (`EN → VI · AI` when Gemini Nano is active, `EN → VI` when Chrome Translator fallback is active).
4. **Tests & Verification:**
   - Update unit tests in `translation-policy.spec.ts` and `tinylid-and-translator.spec.ts` covering committed-only overlay source, Gemini Nano `clone()` + `destroy()`, automatic fallback to Chrome `Translator` on unavailable/error/timeout, and full gates (`arch`, `typecheck`, `lint`, `test`, `build`, `hygiene`, `speckit-ai done`).

## New Files

- `src/engine/gemini-nano-translator.ts` — Typed Chrome Built-in `LanguageModel` (Gemini Nano) subtitle translator with `clone()` isolation and timeout guard.

## Modified Files

- `src/domain/tinyasr.types.ts`, `src/domain/translation-policy.ts`
- `src/engine/translator.service.ts`
- `src/extension/live-translator.ts`, `src/extension/offscreen.ts`, `src/extension/background.ts`
- `src/ui/popup/use-popup-session.ts`, `src/ui/sidepanel/use-sidepanel-transcript.ts`, `src/ui/sidepanel/sidepanel-app.tsx`
- `src/domain/__tests__/translation-policy.spec.ts`, `src/engine/__tests__/tinylid-and-translator.spec.ts`

## Dependencies

- None.

## Risks & Mitigations

- **Gemini Nano unavailable or disabled on user's Chrome:** Automatically falls back to Chrome `Translator` with zero error interruption.
- **Context window exhaustion over long videos:** Every translation clones the system-primed base session (`clone()`) and destroys the clone immediately in `finally`, maintaining O(1) memory/token usage indefinitely.
- **Prompt output formatting quirks (quotes / commentary):** Strict concise system prompt + output sanitizer stripping surrounding quotes and extra lines, falling back to `Translator` if empty.
