# TinySub — Documentation & SDD Entry Point

- **Architecture & Layer Law:** `src/domain -> src/engine -> src/extension | src/ui` (verified by `pnpm arch`).
- **Design System Source of Truth:** [MASTER.md](../design-system/tinysub/MASTER.md) (generated via `ui-ux-pro-max`).
- **SDD Workflow:** [specs/_workflow.md](../specs/_workflow.md) (`idea -> start -> spec -> plan -> tasks -> implement -> review -> done`).
- **Milestones Roadmap:**
  1. `m1-live-tab-subtitles`: Live tab subtitles (Offscreen `tabCapture` + TinyASR WASM + Shadow DOM Fullscreen overlay + Popup).
  2. `m2-sidepanel-seek-bookmarks`: Side Panel live transcript, Click-to-Seek `video.currentTime`, `Alt+B` bookmarks, `.srt`/`.vtt`/`.md` export.
  3. `m3-bilingual-and-autolang`: On-device bilingual translation (Chrome `Translator` API) + `tinylid` auto language detection.
  4. `m4-offline-file-to-srt`: Drag-and-drop `.mp4`/`.mp3`/`.wav` File-to-SRT Studio (`tinyasr_file_*`, ~65× real-time).
