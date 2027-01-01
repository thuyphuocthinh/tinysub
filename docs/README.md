# TinySub — Documentation Index

- **Project Overview & Quick Start:** [README.md](../README.md)
- **System Architecture & Pipelines:** [ARCHITECTURE.md](ARCHITECTURE.md) (`src/domain -> src/engine -> src/extension | src/ui`, verified by `pnpm arch`)
- **How It Works (Vietnamese):** [HOW-IT-WORKS.md](HOW-IT-WORKS.md) (audio → recognition → pauses → translation, algorithms and glossary)
- **Design System Source of Truth:** [MASTER.md](../design-system/tinysub/MASTER.md)
- **SDD Workflow:** [specs/_workflow.md](../specs/_workflow.md) (`idea -> start -> spec -> plan -> tasks -> implement -> review -> done`)

## Completed Milestones

1. **M1 — `m1-live-tab-subtitles`**: Live tab subtitles (Offscreen `tabCapture` + TinyASR WASM + video-anchored Shadow DOM Fullscreen overlay + React 19 / Tailwind v4 Popup).
2. **M2 — `m2-sidepanel-seek-bookmarks`**: Side Panel live transcript history, Click-to-Seek `video.currentTime`, `Alt+B` quick bookmarks, and offline `.SRT`/`.VTT`/`.MD` exporters.
3. **M3 — `m3-bilingual-and-autolang`**: `TinyLID` auto language detection, on-device bilingual translation (Gemini Nano `AI` + Chrome `Translator` `Fast` mode), non-blocking startup, subtitle visibility toggles, and `VI | EN` localization.
4. **M4 — `m4-offline-file-to-srt`**: Offline drag-and-drop File-to-SRT Studio (`tinyasr_file_*`), synced media playback, inline cue editing, English-pivot translation (`JA → EN → VI`), and live `Fast | AI` re-translation.
