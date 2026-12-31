# Test Cases: m4-offline-file-to-srt

| ID | Category | Scenario | Expected Result | AC |
|---|---|---|---|---|
| TC-F1 | Unit / Positive | `buildCuesFromTimedWords` receives timed words with punctuation, `join: true`, `\n`, and `> 1.2s` silence gaps | Splits into accurate `TranscriptCue[]` with word-aligned `startSec`/`endSec`, clean spacing, and `seekable: true` | AC-1 |
| TC-F2 | Unit / Boundary | `buildCuesFromTimedWords` receives long unbroken speech (`> 84` chars or `> 6.5s`) and empty input `[]` | Splits long speech cleanly without dropping words; returns `[]` for empty input | AC-1 |
| TC-F3 | Unit / Positive | `updateCueText` and `updateCueTranslationText` edit a target cue immutably | Updates only the matching cue; ignores blank text for original; clears translation when set to empty string | AC-1 |
| TC-F4 | Unit / Negative | `validateStudioFile` receives `.mp4`/`.mp3`/`.wav` within limit vs `.pdf` vs `> 250 MB` file vs `0 B` file | Returns `ok: true` for valid media; returns `'unsupported_format'`, `'file_too_large'`, or `'empty_file'` cleanly | AC-1 |
| TC-F5 | Unit / Positive | `TinyAsrWorkerController` runs `transcribe_file` across multi-chunk 16 kHz PCM | Pushes 80k-sample slices, drains `tinyasr_file_next` before and after `tinyasr_file_finish`, emits `file_words` progress `0..1` and `file_done`, frees `tinyasr_file_free` with 0 leaked WASM allocations | AC-2 |
| TC-F6 | Unit / Negative | `tinyasr_file_new` fails returning `0` with error message in `errPtr` | Emits `{ type: 'error', message }` and leaks 0 WASM allocations | AC-2 |
| TC-F7 | Unit / Boundary | `detect_file_lang` runs on audio whose first 10s window is silence and second 10s window is Vietnamese speech | Probes second window, emits `{ type: 'detected_lang', lang: 'vi', confidence }`; falls back cleanly to `'en'` when all windows are silent | AC-2 |
| TC-F8 | Manual / UI States | Live test in Chrome Side Panel (`Tệp → SRT` tab): drop `.mp4`/`.mp3`, cancel mid-run, finish full run, click cue to play, edit typo inline, translate, export `.SRT`/`.VTT`/`.MD` | Smooth transition across Empty → Decoding/Transcribing/Translating → Ready (playable + editable + exportable) and Error recovery without affecting Live Tab subtitles | AC-3, AC-4, AC-5 |
