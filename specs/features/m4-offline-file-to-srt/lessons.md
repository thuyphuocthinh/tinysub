# Lessons: m4-offline-file-to-srt

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m4-offline-file-to-srt

- Always copy the opening slice (`pcm16k.slice(0, MAX_LID_SAMPLE_LENGTH)`) before transferring it to `detect_file_lang` so the full `pcm16k.buffer` stays intact for zero-copy transfer into `transcribe_file`.
- For batch file transcription, probing up to 4 × 10-second windows with `tinylid_detect` prevents intro music or silence from misclassifying spoken language, and defaulting batch translation to Chrome `Translator` (`fast`) keeps long multi-hundred-cue exports near-instant while still allowing optional `AI` mode.
