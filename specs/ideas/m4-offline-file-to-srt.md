# Idea: m4-offline-file-to-srt

> **Depends-on**: m2-sidepanel-seek-bookmarks

## Problem

Creators, students, and viewers with local `.mp4`/`.mp3`/`.m4a`/`.wav` files need fast offline `.srt`/`.vtt` generation without paying for CapCut Pro or uploading private files to cloud services.

## Rough Scope

- Extend `TinyAsrWasmBridge` with `tinyasr_file_new / push / next / finish` (~65× real-time).
- Add a File-to-SRT Studio tab inside Side Panel with drag-and-drop audio/video decoding, inline cue editing, click-to-play word sync, and `.srt`/`.vtt` download.
