# Review: m3 translation mode and fast start

> **Target Spec:** `specs/active/m3-translation-mode-and-fast-start/targets/m3-bilingual-and-autolang.md`
> **Feature Type:** Feature with API / business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- **Clean Code & SOLID:**
  - `src/domain/tinyasr.types.ts`, `src/domain/translation-policy.ts`, and `src/domain/i18n.ts` stay pure TypeScript with zero Chrome/React coupling (`resolveTranslationMode` isolates legacy/unknown storage fallback).
  - `src/engine/gemini-nano-translator.ts` and `src/engine/translator.service.ts` use monotonic `configSeq` guards so late-resolving `LanguageModel.create()` / `Translator.create()` sessions are immediately destroyed on mode switch or `dispose()`.
  - `src/extension/offscreen.ts` cleanly decouples TinyASR audio capture start from background translator warm-up (`configureTranslatorInBackground`), entering `'listening'` immediately and translating the current `committedLine` as soon as the engine is ready.
  - `src/extension/tab-bridge.ts` consolidates `loadSavedSettings`, `saveSavedSettings`, and `syncOverlayStyle`, keeping `src/extension/background.ts` under 350 lines and DRY.
  - `src/ui/popup/popup-app.tsx` reuses `<SegmentedGroup>` for the translation mode switcher (`Nhanh & Nhẹ` / `Tự nhiên (AI)`) with zero raw `<button>`, `<input>`, or `<select>` outside `src/ui/components/**`.
- **Automated Gate Results:**
  - `npx speckit-ai hygiene`: 15 file(s), 0 warning(s).
  - `pnpm arch`: 48 modules, 135 dependencies, 0 violations.
  - `pnpm typecheck`: 0 errors.
  - `pnpm lint`: 0 errors.
  - `pnpm build`: Vite Pass 1 + zero-React Pass 2 IIFE (`dist/content-overlay.js`) built cleanly.

---

## 5b. Test Review

- **Positive & Boundary Coverage:**
  - `TC-M1`: `resolveTranslationMode` validates `'fast'`, `'ai'`, `undefined`, and unknown strings (`src/domain/__tests__/translation-policy.spec.ts`).
  - `TC-M2` & `TC-M3`: Verifies `'fast'` mode skips `LanguageModel.availability` and `LanguageModel.create` completely in `inspectTranslationState`, `prepareTranslationPack`, and `OnDeviceTranslatorService.configure` (`src/engine/__tests__/tinylid-and-translator.spec.ts`).
- **Concurrency & Lifecycle Coverage:**
  - `TC-M4`: Simulates a slow pending `LanguageModel.create()` while switching `'ai'` → `'fast'`; asserts the late Nano session calls `destroy()` immediately and does not hijack the active `'translator'` engine.
  - `TC-M5`: Verifies live mid-session `'ai'` → `'fast'` switching disposes the active Nano base session and routes subsequent translations to `Translator`.
- **Result:** `pnpm test` — 5 test files, **25/25 tests passed**.

---

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Verification / Test | Status | Notes |
|---|---|---|---|---|
| AC-1 | Domain `TranslationMode` (`'ai' \| 'fast'`), `resolveTranslationMode`, snapshot/settings contracts, and VI/EN i18n labels | `translation-policy.spec.ts` (`TC-M1`), `pnpm typecheck`, `pnpm arch` | Pass | Backward-compatible fallback to `'ai'` for existing stored settings. |
| AC-3 | Non-blocking TinyASR fast start, `'fast'` mode skipping Gemini Nano completely, and `configSeq` race cancellation | `tinylid-and-translator.spec.ts` (`TC-M2`..`TC-M5`), `offscreen.ts` inspection | Pass | TinyASR enters `'listening'` immediately; late Nano sessions destroyed with zero leak. |
| AC-5 | Reusable `<SegmentedGroup>` mode toggle in Popup (hidden when `translateTo === 'off'`), strict hygiene & architecture gates | `npx speckit-ai hygiene`, `pnpm arch`, `pnpm lint`, `pnpm build` | Pass | 0 warnings, 0 ESLint violations, zero React outside `src/ui/`. |

### Lessons Learned

- Always decouple local ASR startup (`TinyASR`) from heavy on-device LLM warm-up (`LanguageModel.create`): starting audio capture and entering `'listening'` immediately while warming up Gemini Nano asynchronously eliminates the 2–6 s perceived startup delay without sacrificing translation quality.
- Any async session initialization that allocates heavy GPU/RAM resources (`LanguageModel.create`, `Translator.create`) must guard its completion with a monotonic sequence token (`configSeq`) and call `session.destroy()` if `dispose()` or a mode switch occurred while the promise was in flight.
