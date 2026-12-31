# Test Cases: m3-gemini-nano-translation

| TC ID | AC | Category | Scenario | Expected Result |
|---|---|---|---|---|
| TC-01 | AC-3 | Positive | `buildOverlayTranslationSource(committedLine)` receives committed subtitle text or empty/whitespace text | Trims committed text cleanly without accepting tentative `liveLine` words |
| TC-02 | AC-3 | Positive | `OnDeviceTranslatorService` when both `globalThis.LanguageModel` (Gemini Nano) and `globalThis.Translator` are `'available'` | Selects `engine: 'nano'`, uses `clone()` per prompt, strips surrounding quotes, destroys cloned session in `finally` |
| TC-03 | AC-3 | Negative | Gemini Nano `prompt()` throws or returns empty while Chrome `Translator` is available | Automatically falls back to `Translator.translate()`, still destroys cloned session and caches result |
| TC-04 | AC-3 | Negative | `globalThis.LanguageModel` is absent or `'unavailable'`, while `globalThis.Translator` is `'available'` / `'downloadable'` | Falls back smoothly to Chrome `Translator` (`engine: 'translator'`) or reports `'needs_download'` |
| TC-05 | AC-5 | Gate | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene` | 0 violations, 0 errors, 0 warnings |
