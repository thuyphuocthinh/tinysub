# Plan: m4-offline-file-to-srt

## Approach

1. **Pure Domain Cue Segmentation (`src/domain/file-cue-builder.ts`)**:
   - Build subtitle cues directly from TinyASR's word-level timestamps (`TinyAsrWord[]`), splitting at sentence punctuation, newlines, `> 1.2s` silence gaps, `84` chars, or `6.5s` duration so exported `.srt`/`.vtt` files align tightly with spoken words.
   - Provide pure immutable helpers for inline cue editing (`updateCueText`, `updateCueTranslationText`) and upfront file format/size validation (`validateStudioFile`, `MAX_STUDIO_FILE_BYTES = 250 MB`).
2. **Modular WASM File Engine (`src/engine/`)**:
   - Extract `TinyAsrWorkerController` into `src/engine/tinyasr-worker.controller.ts` to keep `tinyasr-wasm.bridge.ts` cleanly focused on live sessions & linear memory utilities (`< 220` lines).
   - Add `src/engine/tinyasr-file.bridge.ts` implementing the verified `tinyasr_file_*` C ABI (5-second `80_000`-sample chunk loop + `tinyasr_file_next` drain + `finally` cleanup) and multi-window `detectFileLanguage` (probes up to 4 × 10-second windows to skip intro music/silence).
   - Add `src/engine/audio-file-decoder.ts` (`AudioContext.decodeAudioData` + `OfflineAudioContext` 16 kHz mono resampling with guaranteed `close()` in `finally`).
   - Add `src/engine/file-transcriber.client.ts` spawning an isolated `tinyasr-worker.js` instance, reusing shared `tinysub-assets-v1` model cache, emitting typed stage/progress/cue updates, optionally translating finished cues with `OnDeviceTranslatorService`, and supporting immediate cancellation via `worker.terminate()`.
3. **Reusable Studio UI inside Side Panel (`src/ui/`)**:
   - Add shared primitives `<FileDropzone>` (`src/ui/components/file-dropzone.tsx`) and `<TextInput>` (`src/ui/components/text-input.tsx`) so zero raw `<input>`/`<button>`/`<select>` leak outside `src/ui/components/**`.
   - Add a sleek compact `Trực tiếp` | `Tệp → SRT` mode toggle in Side Panel header (`sidepanel-app.tsx`).
   - Build `src/ui/sidepanel/studio/` (`use-file-studio.ts`, `studio-cue-card.tsx`, `studio-panel.tsx`) featuring drag-and-drop upload, compact local `<audio>`/`<video>` playback with click-to-seek and active-cue highlight, inline editing, optional bilingual translation (`Nhanh` / `AI`), and direct `.SRT` / `.VTT` / `.MD` export via `<ExportBar>`.

## New files

- `src/domain/file-cue-builder.ts`: Pure timed-word → cue segmentation, inline cue editing, and studio file validation.
- `src/engine/tinyasr-file.bridge.ts`: Verified `tinyasr_file_*` WASM bridge + multi-window file language detection.
- `src/engine/tinyasr-worker.controller.ts`: Extracted worker command controller handling live sessions, TinyLID, and file transcription.
- `src/engine/audio-file-decoder.ts`: Local audio/video decoding to 16 kHz mono Float32 PCM.
- `src/engine/file-transcriber.client.ts`: Dedicated cancellable worker + optional batch translation orchestrator.
- `src/ui/components/file-dropzone.tsx`: Shared drag-and-drop / click file input primitive.
- `src/ui/components/text-input.tsx`: Shared inline text editing input primitive.
- `src/ui/sidepanel/studio/use-file-studio.ts`: Studio state hook (file ObjectURL lifecycle, transcription job, media seek/active time, inline edit).
- `src/ui/sidepanel/studio/studio-cue-card.tsx`: Playable, active-highlighted, inline-editable cue card for Studio.
- `src/ui/sidepanel/studio/studio-panel.tsx`: Complete 4-state File-to-SRT Studio view inside Side Panel.
- `src/domain/__tests__/file-cue-builder.spec.ts`: Unit tests for timed-word cue segmentation, inline edits, and file validation.
- `src/engine/__tests__/tinyasr-file.bridge.spec.ts`: Unit tests for `tinyasr_file_*` WASM lifecycle, zero memory leaks, error handling, and multi-window file language detection.

## Modified files

- `src/domain/tinyasr.types.ts`: Add `detect_file_lang`, `transcribe_file` worker commands and `file_words`, `file_done` worker events.
- `src/domain/i18n.ts`: Add complete VI/EN `studio` dictionary strings.
- `src/engine/tinyasr-wasm.bridge.ts`: Expose `getLoadedModelPtr` / `getExports` and remove moved `TinyAsrWorkerController`.
- `src/engine/tinyasr.worker.ts`: Import `TinyAsrWorkerController` from `./tinyasr-worker.controller`.
- `src/engine/__tests__/tinyasr-wasm.bridge.spec.ts` & `src/engine/__tests__/tinylid-and-translator.spec.ts`: Update `TinyAsrWorkerController` import path.
- `src/ui/sidepanel/sidepanel-app.tsx`: Add compact `Trực tiếp` | `Tệp → SRT` tab switcher mounting `<StudioPanel>` cleanly.

## Dependencies

None — 100% browser Web Audio API + existing TinyASR WASM + Tailwind/Lucide/React.

## Risks & Mitigations

- **Large video files exhausting `decodeAudioData` RAM**: Mitigated by rejecting files `> 250 MB` upfront with a clear localized message and closing `AudioContext` immediately after decoding.
- **Intro music/silence fooling single-shot TinyLID**: Mitigated by probing up to 4 × 10-second windows before falling back cleanly to `'en'`.
- **Blob ObjectURL memory leaks**: Mitigated by revoking the previous `ObjectURL` on file replacement and inside `useEffect` cleanup.
- **WASM memory leaks on mid-file error**: Mitigated by freeing `tinyasr_file_free` and all temporary allocations strictly inside `try/finally`.
