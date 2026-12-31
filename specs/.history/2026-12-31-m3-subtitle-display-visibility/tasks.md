# Tasks: m3 subtitle display visibility

> **Micro-Phasing Rules & Phase Delta Protocol**:
> 1. Limit each task item to creating or modifying at most 2-3 files.
> 2. Before modifying code for each Phase: AI MUST generate a Delta Artifact preview (showing 100% full code for every changed file) for user review via chat.
> 3. Only implement changes to disk after the user explicitly approves ("proceed" / "go ahead").
> 4. Do not auto-commit git between phases. After completing each Phase: run tests/lint, update tasks.md, and wait for the next Phase instruction.
> 5. Never one-shot all phases in a single turn.

## Phase 1: Setup

- [x] Add `SubtitleDisplayMode`, visibility resolver helpers, and VI/EN labels in `src/domain/tinyasr.types.ts`, `src/domain/translation-policy.ts`, and `src/domain/i18n.ts` `[Phục vụ AC-1, AC-5]`

## Phase 2: Logic

- [x] Extract `src/extension/overlay-dom.ts`, style translated-only mode in `src/extension/overlay-styles.ts`, add instant visibility re-render in `src/extension/content-overlay.ts`, and forward effective `displayMode` in `src/extension/tab-bridge.ts` `[Phục vụ AC-4]`

## Phase 3: UI / API

- [x] Refine `SegmentedGroup` for 4-segment fit and add synchronized `<SegmentedGroup>` subtitle visibility switcher in Popup (`use-popup-session.ts`, `popup-app.tsx`) and Side Panel (`use-sidepanel-transcript.ts`, `cue-card.tsx`, `sidepanel-app.tsx`) covering Loading / Empty / Success / Error states `[Phục vụ AC-4, AC-5]`

## Phase 4: Tests

- [x] 4A: Maintain `test-cases.md` covering positive, negative, and boundary visibility scenarios `[Phục vụ AC-1, AC-4]`
- [x] 4B: Implement automated unit tests in `src/domain/__tests__/translation-policy.spec.ts` and verify all gates (`hygiene`, `arch`, `typecheck`, `lint`, `test`, `build`) `[Phục vụ AC-1, AC-4, AC-5]`
