# Tasks: m3 translation mode and fast start

> **Micro-Phasing Rules & Phase Delta Protocol**:
> 1. Limit each task item to creating or modifying at most 2-3 files.
> 2. Before modifying code for each Phase: AI MUST generate a Delta Artifact preview (showing 100% full code for every changed file) for user review via chat.
> 3. Only implement changes to disk after the user explicitly approves ("proceed" / "go ahead").
> 4. Do not auto-commit git between phases. After completing each Phase: run tests/lint, update tasks.md, and wait for the next Phase instruction.
> 5. Never one-shot all phases in a single turn.

## Phase 1: Setup

- [x] Add `TranslationMode`, `resolveTranslationMode`, and VI/EN labels in `src/domain/tinyasr.types.ts`, `src/domain/translation-policy.ts`, and `src/domain/i18n.ts` `[Phục vụ AC-1, AC-5]`

## Phase 2: Logic

- [x] Support `mode: TranslationMode` and `configSeq` late-session cancellation in `src/engine/gemini-nano-translator.ts` and `src/engine/translator.service.ts` `[Phục vụ AC-3]`
- [x] Decouple TinyASR startup from translator warm-up and propagate `translationMode` in `src/extension/live-translator.ts`, `src/extension/tab-bridge.ts`, `src/extension/offscreen.ts`, and `src/extension/background.ts` `[Phục vụ AC-3]`

## Phase 3: UI / API

- [x] Wire `translationMode` in `src/ui/popup/use-popup-session.ts`, `src/ui/popup/popup-app.tsx` (`<SegmentedGroup>` shown when `translateTo !== 'off'`, covering Loading / Empty / Success / Error states), and `src/ui/sidepanel/use-sidepanel-transcript.ts` `[Phục vụ AC-1, AC-3, AC-5]`

## Phase 4: Tests

- [x] 4A: Maintain `test-cases.md` covering positive, negative, boundary, and concurrency race scenarios `[Phục vụ AC-1, AC-3, AC-5]`
- [x] 4B: Implement automated unit tests in `src/domain/__tests__/translation-policy.spec.ts` and `src/engine/__tests__/tinylid-and-translator.spec.ts` and verify all gates (`hygiene`, `arch`, `typecheck`, `lint`, `test`, `build`) `[Phục vụ AC-1, AC-3, AC-5]`
