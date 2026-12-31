# Lessons: m2-sidepanel-seek-bookmarks

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m2-sidepanel-seek-bookmarks

- Serialize `chrome.storage.session` read-modify-write updates through a tiny promise queue (`enqueue`) in `session-store.ts` so rapid back-to-back ASR commits cannot clobber each other.
- Enforce `no-restricted-syntax` in ESLint banning raw `<button>`, `<input>`, and `<select>` outside `src/ui/components/**` so shared primitives (`Button`, `SearchInput`, `Select`, `SegmentedGroup`, `StatusPill`, `EmptyState`) are guaranteed to be reused across Popup, Side Panel, and future surfaces.
- Pass active tab `title` from Popup's `chrome.tabs.query` in `START_TAB_SUBTITLES` and export files via client-side `Blob` URLs to keep MV3 manifest permissions minimal (no `"tabs"`, `"downloads"`, or `"<all_urls>"`).
- Pre-query `windowId` on Popup mount so `chrome.sidePanel.open({ windowId })` executes synchronously inside the click handler without losing the transient MV3 user gesture.
