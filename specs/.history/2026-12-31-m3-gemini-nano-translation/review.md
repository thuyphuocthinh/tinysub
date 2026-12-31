# Review: m3-gemini-nano-translation

## 5a. Code Review

- **Committed-Only Overlay Source:** Simplified `buildOverlayTranslationSource` in `src/domain/translation-policy.ts` to translate finalized `committedLine` text only, eliminating homophone mistranslations caused by tentative grey `liveLine` words (`"no"` vs `"know"`).
- **Gemini Nano Primary + Chrome Translator Fallback:** Implemented `src/engine/gemini-nano-translator.ts` binding standard `globalThis.LanguageModel` (`availability`, `create` with subtitle-specific `initialPrompts`, `temperature: 0.2`, `topK: 3`, per-turn `clone()` + `destroy()`, serialized queue, 4.5s abort timeout, output sanitization). Upgraded `src/engine/translator.service.ts` so `OnDeviceTranslatorService` prefers Gemini Nano (`engine: 'nano'`) and falls back transparently to Chrome `Translator` (`engine: 'translator'`) on unavailability, error, or timeout.
- **Engine Visibility & Hygiene:** Relayed `translationEngine` through `live-translator.ts` → `offscreen.ts` → `background.ts` → Side Panel header chip (`EN → VI · AI` when Gemini Nano is active). Passed `pnpm arch` (0 violations), `pnpm typecheck`, `pnpm lint`, `pnpm build`, and `npx speckit-ai hygiene` (0 errors, 0 warnings).

## 5b. Test Review

- Designed `specs/active/m3-gemini-nano-translation/test-cases.md` (`TC-01` → `TC-05`).
- `pnpm test` (`vitest run`): 5 test files / 23 tests passed, covering committed-only overlay source, Gemini Nano `clone()` / `destroy()` isolation, quote sanitization, automatic fallback to Chrome `Translator` on prompt error, and unavailability degradation.

## 5e. Summary & Requirements Traceability Matrix

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | Domain contracts (`TranslationEngine`, `TabSessionSnapshot.translationEngine`) | `tinyasr.types.ts`, `pnpm typecheck` | Pass | Clean union `'nano' \| 'translator' \| 'none'` |
| AC-2 | On-device `tinylid` WASM bridge & `Auto` language detection | `tinylid-and-translator.spec.ts` | Pass | Preserved untouched |
| AC-3 | Committed-only overlay source + Gemini Nano primary with automatic Chrome `Translator` fallback | `gemini-nano-translator.ts`, `translator.service.ts`, `TC-01`..`TC-04` | Pass | Verified `clone()`/`destroy()` isolation and fallback on error |
| AC-4 | Bilingual overlay, Side Panel (`EN → VI · AI` chip), and exporters | `offscreen.ts`, `background.ts`, `sidepanel-app.tsx` | Pass | Shows `AI` chip only when Gemini Nano is active |
| AC-5 | Strict shared UI primitives, zero raw controls, all gates green with 0 warnings | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene` (`TC-05`) | Pass | 23/23 tests pass, 0 ESLint errors, 0 hygiene warnings |

### Lessons Learned

- Never feed tentative uncommitted ASR tails (`liveLine`) into a live translator: transient homophones (e.g. `"no"` before `"know"` resolves) produce jarring mistranslations that disappear when translating finalized `committedLine` and merged sentences only.
- When using Chrome Built-in `LanguageModel` (Gemini Nano) for long-running subtitle sessions, prime one base session with `initialPrompts` and call `baseSession.clone()` per translation (destroying the clone in `finally`) so token usage remains O(1) across multi-hour videos.
- Do not pass `expectedOutputs: [{ type: 'text', languages: ['vi'] }]` to `LanguageModel.availability()` since Chrome's Prompt API language whitelist currently lags behind Gemini Nano's actual multilingual capabilities; check default `availability()` and let the system prompt direct target language output, with Chrome `Translator` as instant fallback.
