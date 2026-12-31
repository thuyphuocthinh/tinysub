# Tasks: m4-offline-file-to-srt

> **Micro-Phasing Rules & Phase Delta Protocol**:
> 1. Limit each task item to creating or modifying at most 2-3 files.
> 2. Before modifying code for each Phase: AI MUST generate a Delta Artifact preview (showing 100% full code for every changed file) for user review via chat.
> 3. Only implement changes to disk after the user explicitly approves ("proceed" / "go ahead").
> 4. Do not auto-commit git between phases. After completing each Phase: run tests/lint, update tasks.md, and wait for the next Phase instruction.
> 5. Never one-shot all phases in a single turn.

## Phase 1: Setup

- [x] Extend `WorkerCommand` / `WorkerEvent` in `src/domain/tinyasr.types.ts`, create `src/domain/file-cue-builder.ts`, and add VI/EN `studio` copy in `src/domain/i18n.ts` `[Phục vụ AC-1, AC-4]`

## Phase 2: Logic

- [x] Create `src/engine/tinyasr-file.bridge.ts`, extract `src/engine/tinyasr-worker.controller.ts`, and update `src/engine/tinyasr-wasm.bridge.ts` + `src/engine/tinyasr.worker.ts` `[Phục vụ AC-2]`
- [x] Create `src/engine/audio-file-decoder.ts` and `src/engine/file-transcriber.client.ts` (isolated cancellable worker + shared cache + optional batch translation) `[Phục vụ AC-3]`

## Phase 3: UI / API

- [x] Create shared UI primitives `src/ui/components/file-dropzone.tsx` and `src/ui/components/text-input.tsx` `[Phục vụ AC-4, AC-5]`
- [x] Build `src/ui/sidepanel/studio/use-file-studio.ts`, `studio-cue-card.tsx`, `studio-panel.tsx`, and wire the `Trực tiếp | Tệp → SRT` tab switcher in `src/ui/sidepanel/sidepanel-app.tsx` covering Empty, Loading, Success, and Error states `[Phục vụ AC-4, AC-5]`

## Phase 4: Tests

- [x] 4A: Maintain `test-cases.md` covering positive, negative, boundary, memory-safety, and UI state scenarios `[Phục vụ AC-1..AC-5]`
- [x] 4B: Implement automated unit tests in `src/domain/__tests__/file-cue-builder.spec.ts` and `src/engine/__tests__/tinyasr-file.bridge.spec.ts`, update controller test imports, and verify all gates (`hygiene`, `arch`, `typecheck`, `lint`, `test`, `build`) `[Phục vụ AC-1, AC-2, AC-5]`
