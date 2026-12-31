# Test Cases: m2-sidepanel-seek-bookmarks

| TC ID | AC | Category | Scenario | Expected Result |
|---|---|---|---|---|
| TC-01 | AC-2 | Positive | `extractCommittedChunk` receives `commit` events with word `start`/`end` timestamps | Returns joined text and duration clamped within `[0.6s, 15s]`; ignores `partial`/`replace` events |
| TC-02 | AC-2 | Boundary | `extractCommittedChunk` receives empty or whitespace-only commits, or words without numeric timestamps | Returns `null` for empty commits; falls back to char-length duration estimate `[1.2s, 8s]` |
| TC-03 | AC-2 | Positive | `mergeCommittedCue` merges consecutive short fragments without terminal punctuation within 4s & ≤ 110 chars | Single cue preserving earliest `startSec` and extended `endSec` |
| TC-04 | AC-2 | Boundary | `mergeCommittedCue` does NOT merge after terminal punctuation (`.`, `?`, `!`), when user seeks backwards (`startSec < last.startSec - 1`), when gap > 4s, or when merged length > 110 chars | Appends a new distinct `TranscriptCue` |
| TC-05 | AC-3 | Positive | `toggleCueBookmark` flips target cue `bookmarked` immutably; `bookmarkLatestCue` bookmarks latest cue once and reports `changed: false` when already bookmarked or list is empty | Accurate immutable state and `changed` flag |
| TC-06 | AC-4 | Positive | `formatDisplayTimestamp`, `formatSrtTimestamp`, `formatVttTimestamp` with sub-hour, multi-hour, negative, and `NaN` values | Clamps invalid/negative to `0`, formats `MM:SS` / `H:MM:SS`, `HH:MM:SS,mmm`, `HH:MM:SS.mmm` |
| TC-07 | AC-4 | Boundary | `exportToSrt` & `exportToVtt` with a long 150-char cue and a single 50-char unbreakable token | Every line ≤ 42 chars, every cue ≤ 2 lines, monotonic proportional timestamps, valid `WEBVTT` header |
| TC-08 | AC-4 | Positive | `exportToMarkdown` with `title`, mixed bookmarked/regular cues, and `bookmarksOnly: true` | Emits `# Title`, marks bookmarked cues with `**[MM:SS]** ★`, filters accurately when `bookmarksOnly: true` |
| TC-09 | AC-1, AC-5 | Static / Gate | Architecture, TypeScript, ESLint (zero raw `<button>`/`<input>`/`<select>` outside `src/ui/components/**`), Build (`sidepanel.html` + pure IIFE `content-overlay.js`), Hygiene | 0 violations, 0 errors, 0 warnings |
