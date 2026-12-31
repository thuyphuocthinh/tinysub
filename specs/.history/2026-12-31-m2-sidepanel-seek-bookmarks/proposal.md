# Proposal: m2-sidepanel-seek-bookmarks

> **Depends-on**: m1-live-tab-subtitles
> **Affects**: m2-sidepanel-seek-bookmarks

## Problem

Live subtitles disappear once spoken. Viewers watching long lectures, talks, or meetings need a persistent Side Panel transcript to search, click any line to seek the `<video>` back to that timestamp, bookmark key moments (`Alt+B`), and export `.srt` / `.vtt` / `.md`.

## Rough Scope

- Add MV3 `sidePanel` + popup button calling `chrome.sidePanel.open()`.
- Capture `video.currentTime` from the active tab `<video>` per committed cue and support Click-to-Seek.
- Add `Alt+B` shortcut (`commands` API) and inline bookmark button + filtered Bookmarks tab.
- Implement pure `subtitle-exporter.ts` (`.srt` / `.vtt` ≤ 42 chars/line, max 2 lines/cue, and Markdown notes).
