# Proposal: m4-offline-file-to-srt

> **Depends-on**: m2-sidepanel-seek-bookmarks
> **Affects**: m4-offline-file-to-srt

## Why

Creators, learners, and viewers with local `.mp4` / `.webm` / `.mp3` / `.m4a` / `.wav` recordings need fast, private, zero-cost `.srt` / `.vtt` / `.md` subtitle generation without paying for subscription editors or uploading private media to cloud servers. TinyASR's WASM binary already ships batch file transcription (`tinyasr_file_*`, ~65× real-time) and TinyLID language detection (`tinylid_detect`) in the same cached binary.

## What

1. **Domain Layer (`src/domain/`)**: Extend worker commands/events for batch file transcription and file language detection; add pure `file-cue-builder.ts` (timed-word → subtitle cue segmentation, inline text/translation editing, file validation) and complete `VI | EN` Studio copy in `i18n.ts`.
2. **Engine Layer (`src/engine/`)**: Add `tinyasr-file.bridge.ts` implementing the verified `include/tinyasr.h` `tinyasr_file_*` C ABI + multi-window TinyLID probing; extract `tinyasr-worker.controller.ts` for clean SRP; add `audio-file-decoder.ts` (Web Audio 16 kHz mono decoding) and `file-transcriber.client.ts` (dedicated cancellable Worker + shared Cache Storage + optional batch on-device translation).
3. **UI Layer (`src/ui/`)**: Add reusable `<FileDropzone>` and `<TextInput>` primitives in `src/ui/components/`; add a clean **`Trực tiếp` | `Tệp → SRT`** switcher in Side Panel; build File-to-SRT Studio with drag-and-drop file upload, progress bar + cancel, built-in local `<audio>`/`<video>` click-to-seek preview with active-cue highlighting, inline cue editing, optional bilingual translation (`Nhanh` / `AI`), and `.SRT` / `.VTT` / `.MD` export.
