# Spec: m4-offline-file-to-srt

> **Decisions**:
> **Contracts**:

## Overview

Milestone 4 adds an **Offline File-to-SRT Studio** directly inside the **TinySub** Side Panel. Users can drag and drop local audio/video files (`.mp4`, `.webm`, `.mp3`, `.m4a`, `.wav`, `.ogg`, `.flac`), transcribe them 100% locally via TinyASR's batch `tinyasr_file_*` WASM API (~65× real-time) with optional `Auto` language detection and on-device bilingual translation, verify cues with click-to-play audio/video sync, edit typos inline, and export standard `.srt`, `.vtt`, or `.md` files.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a content creator or student with a local `.mp4` or `.mp3` recording, I want to drag and drop it into TinySub and get accurate `.srt`/`.vtt` subtitles offline in seconds without uploading my file to any server.
- As a reviewer checking generated subtitles, I want to click any cue to play that exact moment in the local file and edit typos inline before exporting.
- As an international learner or creator, I want optional on-device bilingual translation (`Nhanh` or `AI`) on file subtitles so I can export dual-language `.srt`/`.vtt`/`.md` directly.

## Acceptance Criteria

### AC-1: Pure Domain Contracts, Timed-Word Cue Segmentation & Inline Edits
Given word-level timestamp outputs from TinyASR file mode (`TinyAsrWord[]`)
When building, validating, and editing Studio cues in `src/domain/file-cue-builder.ts`
Then:
- `WorkerCommand` adds `detect_file_lang` and `transcribe_file`, and `WorkerEvent` adds `file_words` (`words`, `progress`, `positionSec`) and `file_done` (`lang`, `durationSec`, `elapsedSec`).
- `buildCuesFromTimedWords(words)` segments timed words into clean subtitle `TranscriptCue[]` split on sentence punctuation, explicit line breaks, silence gaps (`> 1.2s`), max characters (`<= 84`), or max duration (`<= 6.5s`), preserving accurate `startSec` / `endSec` (`seekable: true`).
- `updateCueText` and `updateCueTranslationText` return updated immutable cue arrays cleanly without mutating input.
- `validateStudioFile(name, mimeType, sizeBytes)` accepts supported audio/video formats up to `MAX_STUDIO_FILE_BYTES` (250 MB) and rejects unsupported extensions or oversized files with typed error codes.

### AC-2: Verified `tinyasr_file_*` WASM Bridge & Multi-Window File Language Detection
Given the real `tinyasr-relaxed.wasm` / `tinyasr.wasm` binary exports (`tinyasr_file_new`, `tinyasr_file_push`, `tinyasr_file_next`, `tinyasr_file_finish`, `tinyasr_file_position`, `tinyasr_file_free`)
When `TinyAsrWorkerController` processes `detect_file_lang` and `transcribe_file`
Then:
- `src/engine/tinyasr-file.bridge.ts` validates the 6 `tinyasr_file_*` exports, allocates temporary PCM/string/error buffers safely, pushes 16 kHz PCM in 5-second (`80_000`-sample) chunks, drains `tinyasr_file_next` after each chunk and after `tinyasr_file_finish`, emits progress `0..1`, and ALWAYS calls `tinyasr_file_free` + deallocates all WASM memory in `finally`.
- `detectFileLanguage` probes up to 4 non-overlapping 10-second windows via `TinyLidWasmBridge` so files with opening music/silence still detect the spoken language reliably.
- `TinyAsrWorkerController` is extracted cleanly into `src/engine/tinyasr-worker.controller.ts` so every engine file remains `<= 350` lines with zero circular dependencies.

### AC-3: Offline Audio/Video Decoding, Dedicated Cancellable Worker & Optional Translation
Given a user drops a local audio/video file and clicks "Tạo phụ đề"
When `src/engine/file-transcriber.client.ts` runs the job
Then:
- `src/engine/audio-file-decoder.ts` reads local media piece by piece with `mediabunny` and resamples 30-second blocks through `OfflineAudioContext` into 16 kHz mono Float32 PCM; a format the library cannot read falls back to `decodeAudioData`.
- `file-transcriber.client.ts` spawns an isolated `tinyasr-worker.js` instance (never interfering with live tab subtitles in `offscreen.ts`), reuses cached WASM/VAD/LID/model files from `tinysub-assets-v1`, streams progress and cues incrementally, and optionally translates completed cues sequentially using `OnDeviceTranslatorService` (`fast` or `ai`).
- Clicking **Hủy / Cancel** terminates the worker and aborts any active translation immediately without leaking memory or Object URLs.

### AC-4: Side Panel File-to-SRT Studio UI (4 States + Local Player Sync + Inline Edit)
Given the Side Panel hosts both Live Tab Subtitles and File-to-SRT Studio
When the user switches to the `Tệp → SRT` tab inside Side Panel
Then:
- **Empty / Idle state**: Displays `<FileDropzone>`, language selector (`Auto` + 11 packs), optional bilingual target selector with inline `Nhanh | AI` switch, and primary Start button.
- **Loading / Processing state**: Displays plain localized stage copy (`Đang tách âm thanh…`, `Đang nhận diện…`, `Đang dịch…`), numeric progress bar (`tabular-nums`), live cue preview, and a Cancel button.
- **Success / Ready state**: Displays a compact local `<audio>` or `<video>` player bound to a cleanly managed `ObjectURL` (revoked on reset/unmount), highlights the currently playing cue, jumps & plays on cue timestamp click, allows inline editing of original and translated cue text via shared `<TextInput>`, and exports `.SRT` / `.VTT` / `.MD` via the existing `<ExportBar>`.
- **Error state**: Displays a calm localized `<InlineAlert tone="error">` with a quick retry/reset action.

### AC-5: Governance, Shared UI Primitives & Full Gate Compliance
Given TinySub's strict architecture and clean-code standards
When running `npx speckit-ai hygiene`, `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`
Then:
- Zero raw `<button>`, `<input>`, `<select>` exist outside `src/ui/components/**` (`<FileDropzone>` and `<TextInput>` live in `src/ui/components/`).
- Zero React imports exist outside `src/ui/`; `dist/content-overlay.js` stays a pure zero-React IIFE; zero extra MV3 manifest permissions are added.
- All files are `<= 350` lines and all functions are `<= 60` lines (0 hygiene warnings), with automated unit tests covering `file-cue-builder.ts` and `tinyasr-file.bridge.ts`.

### AC-6: Choose and change translation
Given người dùng đã chọn ngôn ngữ dịch ở phần phụ đề trực tiếp
When mở Tệp → SRT
Then ngôn ngữ dịch đó được chọn sẵn. Làm xong vẫn đổi được ngôn ngữ dịch hoặc tắt dịch mà không nhận diện lại, và đổi được tiếng nói rồi nhận diện lại.

### AC-7: Even subtitle lines
Given một câu dài hơn một dòng phụ đề
When chia thành nhiều dòng
Then các dòng dài gần bằng nhau, ưu tiên cắt sau dấu phẩy hoặc chỗ nghỉ, không để sót một hai từ thành dòng riêng. Dòng quá ngắn được giữ tối thiểu 5/6 giây nếu không lấn câu sau.

### AC-8: Player always in view
Given danh sách câu dài hơn màn hình
When người dùng bấm một câu hoặc video đang phát
Then trình phát luôn nằm trên cùng và danh sách tự cuộn theo câu đang phát; người dùng vừa tự cuộn hoặc đang sửa thì không tự cuộn.

### AC-9: Nothing lost by accident
Given phụ đề từ tệp đã làm xong, có thể đã sửa tay
When đóng rồi mở lại Side Panel
Then phụ đề, bản dịch và phần đã sửa vẫn còn; chọn lại đúng tệp thì nghe được tiếp. Chỉ lưu chữ và tên tệp trên máy, cửa sổ ẩn danh thì không lưu. Việc nào sẽ ghi đè lên câu đã sửa đều hỏi trước.

### AC-10: Long files
Given một tệp dài tới 4 giờ và không quá 250 MB
When tạo phụ đề
Then âm thanh được đọc từng đoạn nên bộ nhớ không tăng theo độ dài ở tần số gốc, và có phần trăm tiến độ. Dài hơn 4 giờ thì báo rõ, không báo là tệp hỏng.

## Technical Constraints

- Strictly match `include/tinyasr.h` C ABI: `tinyasr_file_new(m, lang, beam, err, errLen)` (5 args), `tinyasr_file_push(f, pcm, n)` (3 args), `tinyasr_file_next(f)` (1 arg), `tinyasr_file_finish(f)` (1 arg), `tinyasr_file_position(f)` (1 arg), `tinyasr_file_free(f)` (1 arg).
- Enforce `MAX_STUDIO_FILE_BYTES = 250 * 1024 * 1024` (250 MB) upfront before `arrayBuffer()` / `decodeAudioData` to prevent out-of-memory browser tab crashes.
- Always revoke `URL.createObjectURL(file)` on file replacement or component unmount.
- Zero additional MV3 manifest permissions required.

## Out of Scope

- Video burning / re-encoding (hardsubbing subtitles into `.mp4` via FFmpeg WASM).
- Multi-file batch queue or cloud storage uploads.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m4-offline-file-to-srt · Creators, learners, and viewers with local .mp4 / .webm / .mp3 / .m4a / .wav recordings need fast, private, zero-cost... · review: code, test · chi tiết: .history/2026-12-31-m4-offline-file-to-srt
