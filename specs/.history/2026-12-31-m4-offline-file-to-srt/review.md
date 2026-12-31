# Review: m4-offline-file-to-srt

> **Target Spec:** `specs/active/m4-offline-file-to-srt/targets/m4-offline-file-to-srt.md`
> **Feature Type:** Feature with API / business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- **Clean Code & SOLID:**
  - `src/domain/file-cue-builder.ts` isolates word-timestamp cue segmentation, immutable inline editing, and media validation (`MAX_STUDIO_FILE_BYTES = 250 MB`) with zero Chrome/React coupling.
  - `src/engine/tinyasr-file.bridge.ts` implements the verified `include/tinyasr.h` `tinyasr_file_*` C ABI cleanly and frees `tinyasr_file_free` + all temporary linear-memory buffers inside `try/finally`.
  - `src/engine/tinyasr-worker.controller.ts` cleanly separates Worker dispatch from `src/engine/tinyasr-wasm.bridge.ts` (zero circular dependencies, every file under 350 lines, every function under 60 lines).
  - `src/engine/audio-file-decoder.ts` always closes `AudioContext` in `finally`; `src/engine/file-transcriber.client.ts` runs an isolated cancellable Worker that shares `tinysub-assets-v1` Cache Storage without interfering with live tab subtitles in `offscreen.ts`.
  - `src/ui/components/file-dropzone.tsx` and `src/ui/components/text-input.tsx` keep all raw `<input>`/`<button>` strictly inside `src/ui/components/**`.
  - `src/ui/sidepanel/studio/use-file-studio.ts` revokes `URL.createObjectURL(file)` on file replacement and unmount.
- **Automated Gate Results:**
  - `npx speckit-ai hygiene`: 0 warning(s).
  - `pnpm arch`: 61 modules, 0 violations.
  - `pnpm typecheck` & `pnpm lint`: 0 errors.
  - `pnpm build`: Pass 1 + Pass 2 zero-React IIFE (`dist/content-overlay.js`) built cleanly.

---

## 5b. Test Review

- **Domain Coverage (`src/domain/__tests__/file-cue-builder.spec.ts`):**
  - `TC-F1`, `TC-F2`: Punctuation, newline, silence gap (`> 1.2s`), max char (`<= 84`), max duration (`<= 6.5s`), and empty input boundaries.
  - `TC-F3`: Immutable inline edit of original and translated cue text (including clearing translation).
  - `TC-F4`: File validation for valid audio/video, empty files, oversized files (`> 250 MB`), and unsupported formats.
- **Engine WASM Bridge Coverage (`src/engine/__tests__/tinyasr-file.bridge.spec.ts`):**
  - `TC-F5`: Multi-chunk 80k-sample push, `tinyasr_file_next` draining before/after `tinyasr_file_finish`, `tinyasr_file_free`, and 0 leaked WASM allocations.
  - `TC-F6`: Clean error propagation and 0 leaked allocations when `tinyasr_file_new` returns `0`.
  - `TC-F7`: Multi-window `detect_file_lang` skipping silent intro windows and falling back cleanly to `'en'` when all windows are silent.
- **Result:** `pnpm test` — 7 test files, **33/33 tests passed**.

---

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Verification / Test | Status | Notes |
|---|---|---|---|---|
| AC-1 | Worker commands/events, pure `file-cue-builder.ts` timed-word segmentation, inline edits, and 250 MB file validation | `file-cue-builder.spec.ts` (`TC-F1`..`TC-F4`), `pnpm typecheck` | Pass | Pure TypeScript, zero Chrome/React imports. |
| AC-2 | Verified `tinyasr_file_*` WASM bridge + multi-window `detect_file_lang` + extracted `tinyasr-worker.controller.ts` | `tinyasr-file.bridge.spec.ts` (`TC-F5`..`TC-F7`), `pnpm arch` | Pass | Verified against live `tinyasr-relaxed.wasm` exports; 0 leaked allocations. |
| AC-3 | `audio-file-decoder.ts` + isolated cancellable `file-transcriber.client.ts` + optional batch translation | `pnpm typecheck`, `pnpm lint`, `pnpm build` | Pass | Reuses `tinysub-assets-v1` cache; immediate `worker.terminate()` on Cancel. |
| AC-4 | Side Panel `Trực tiếp \| Tệp → SRT` switcher + 4-state Studio UI with local player sync, inline edit, and `.SRT`/`.VTT`/`.MD` export | `studio-panel.tsx`, `studio-cue-card.tsx`, `use-file-studio.ts`, `pnpm build` | Pass | Revokes `ObjectURL` cleanly; defaults batch translate to `'fast'`. |
| AC-5 | Shared `<FileDropzone>` & `<TextInput>` primitives, 0 raw form controls outside `src/ui/components/**`, 0 hygiene warnings | `npx speckit-ai hygiene`, `pnpm arch`, `pnpm lint`, `pnpm test`, `pnpm build` | Pass | 0 manifest permission additions; zero-React overlay IIFE preserved. |

### Lessons Learned

- Always copy the opening slice (`pcm16k.slice(0, MAX_LID_SAMPLE_LENGTH)`) before transferring it to `detect_file_lang` so the full `pcm16k.buffer` stays intact for zero-copy transfer into `transcribe_file`.
- For batch file transcription, probing up to 4 × 10-second windows with `tinylid_detect` prevents intro music or silence from misclassifying spoken language, and defaulting batch translation to Chrome `Translator` (`fast`) keeps long multi-hundred-cue exports near-instant while still allowing optional `AI` mode.
