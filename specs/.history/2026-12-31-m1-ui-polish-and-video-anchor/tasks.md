# Tasks: m1-ui-polish-and-video-anchor

## Phase 1: Video-Anchored Overlay & Smart Line Wrap
- [x] Add `SubtitleBackdropStyle` (`glass` | `solid` | `outline`) to `src/domain/tinyasr.types.ts` and upgrade `src/domain/transcript.store.ts` to prefer sentence boundaries.
- [x] Update `src/extension/background.ts`, `src/extension/overlay-styles.ts`, and `src/extension/content-overlay.ts` to anchor strictly to the active `<video>` bounding box, support 3 backdrop styles, and add a hover reset-position button.

## Phase 2: Reusable React + Tailwind v4 UI Kit & Popup Redesign
- [x] Configure `tsconfig.json`, `eslint.config.mjs` (ban raw `<select>` / `<input type="range">`), `.dependency-cruiser.cjs` (zero React outside `src/ui/`), and `scripts/build.mjs` (Pass 1 React+Tailwind, Pass 2 zero-React IIFE).
- [x] Create `src/ui/lib/cn.ts`, `src/ui/styles/tokens.css`, and reusable components (`button.tsx`, `inline-alert.tsx`, `segmented-group.tsx`, `select.tsx`, `select-popover.tsx`).
- [x] Rebuild Popup (`popup.html`, `src/ui/popup/main.tsx`, `popup-app.tsx`, `use-popup-session.ts`) and remove legacy `popup.ts`/`popup.css`.

## Phase 3: Tests & Verification
- [x] Extend `src/domain/__tests__/transcript-and-pcm.spec.ts`, run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, write `review.md`, and finish with `npx speckit-ai done`.
