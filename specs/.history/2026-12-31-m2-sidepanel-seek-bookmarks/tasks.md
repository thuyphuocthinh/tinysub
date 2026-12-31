# Tasks: m2-sidepanel-seek-bookmarks

## Phase 1: Setup & Domain Contracts (`src/domain/`, Manifest, Build)
- [x] Extend `src/domain/tinyasr.types.ts` with cue, session transcript, video-time, and Side Panel/seek/bookmark runtime message contracts. `[Phục vụ AC-1, AC-2, AC-3]`
- [x] Update `public/manifest.json` (`sidePanel`, `side_panel.default_path`, `commands` `Alt+B`) and plan `scripts/build.mjs` (`sidepanel.html` in Phase 3B). `[Phục vụ AC-1]`

## Phase 2: Pure Domain Logic (`cue-builder.ts`, `subtitle-exporter.ts`)
- [x] Implement `src/domain/cue-builder.ts` (extract committed speech chunks, merge short fragments into sentence cues, toggle/bookmark latest cue). `[Phục vụ AC-2, AC-3]`
- [x] Implement `src/domain/subtitle-exporter.ts` (`.srt` / `.vtt` with strict ≤ 42 chars/line × max 2 lines splitting, `.md` notes with bookmark highlight & filter). `[Phục vụ AC-4]`

## Phase 3: Extension Plumbing & Side Panel UI
- [x] Add `src/extension/session-store.ts` & `src/extension/overlay-media.ts`, update `src/extension/offscreen.ts`, `src/extension/background.ts`, `src/extension/content-overlay.ts`, and `src/extension/overlay-styles.ts` for timestamped cues, Click-to-Seek, `Alt+B` command, and Shadow DOM toast feedback. `[Phục vụ AC-2, AC-3]`
- [x] Add Side Panel trigger button in Popup (`src/ui/popup/use-popup-session.ts`, `popup-app.tsx`) and implement Side Panel (`sidepanel.html`, `src/ui/sidepanel/*`) with shared UI primitives (`SearchInput`, `StatusPill`, `EmptyState`, `Button`) covering Loading, Empty (no cues / no bookmarks / no search hits), Success (search, All/Bookmarks filter, Click-to-Seek, inline bookmark, auto-scroll, offline `.SRT`/`.VTT`/`.MD` export), and Error states. `[Phục vụ AC-1, AC-3, AC-4, AC-5]`

## Phase 4: Tests & Verification
- [x] Design test scenarios in `specs/active/m2-sidepanel-seek-bookmarks/test-cases.md` covering positive, negative, boundary, and UI states. `[Phục vụ AC-2, AC-3, AC-4, AC-5]`
- [x] Implement unit tests in `src/domain/__tests__/cue-and-exporter.spec.ts`, run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, write `review.md`, and close with `npx speckit-ai done`. `[Phục vụ AC-1, AC-2, AC-3, AC-4, AC-5]`
