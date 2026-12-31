# Test Cases: m3 translation mode and fast start

| ID | Category | Scenario | Expected Result | AC |
|---|---|---|---|---|
| TC-M1 | Unit / Boundary | `resolveTranslationMode` receives `'fast'`, `'ai'`, `undefined`, or unknown strings | Returns `'fast'` for `'fast'`; defaults safely to `'ai'` for `'ai'` or invalid/legacy values | AC-1 |
| TC-M2 | Unit / Positive | `OnDeviceTranslatorService.configure('en', 'vi', 'fast')` when both `LanguageModel` and `Translator` exist | Uses Chrome `Translator` (`getActiveEngine() === 'translator'`); NEVER calls `LanguageModel.availability` or `LanguageModel.create` | AC-3 |
| TC-M3 | Unit / Positive | `prepareTranslationPack('en', 'vi', 'fast')` and `inspectTranslationState('en', 'vi', 'fast')` | Skips `LanguageModel` completely and queries/prepares `Translator` only | AC-3 |
| TC-M4 | Unit / Concurrency | Switching `'ai'` → `'fast'` (or calling `dispose()`) while `LanguageModel.create()` is still pending | Late-resolving Gemini Nano session has `destroy()` called immediately and does not overwrite active `'translator'` engine | AC-3 |
| TC-M5 | Unit / Live Switch | Switching `'ai'` → `'fast'` after Nano was active | Previous Nano session is disposed (`destroy()` called), active engine switches to `'translator'`, subsequent translations use `Translator` | AC-3 |
| TC-M6 | Manual / UI States | Popup & Side Panel live test with `translateTo === 'off'` vs `translateTo !== 'off'` | Mode selector hidden when translation is Off; shown cleanly with `<SegmentedGroup>` when enabled; starting subtitles enters `'listening'` immediately without waiting for Gemini Nano warm-up; Side Panel chip updates `EN → VI · AI` ↔ `EN → VI` live | AC-3, AC-5 |
