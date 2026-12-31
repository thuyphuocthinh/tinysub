# Plan: m1-ui-polish-and-video-anchor

## Phase 1: Video Anchoring, Backdrop Styles & Sentence-Aware Display
- `~ MODIFY` `src/domain/tinyasr.types.ts`: add `SubtitleBackdropStyle = 'glass' | 'solid' | 'outline'`, language `badge`, extend `TinySubSettings` & `OVERLAY_STYLE`.
- `~ MODIFY` `src/domain/transcript.store.ts`: sentence-aware `findSentenceAlignedTail` avoiding clipped leading words when a recent sentence fits within the display window.
- `~ MODIFY` `src/extension/background.ts`: persist & forward `backdrop` alongside `fontSizePx`.
- `~ MODIFY` `src/extension/content-overlay.ts` & `+ CREATE` `src/extension/overlay-styles.ts`: track active `<video>` bounding rect (`ResizeObserver`, passive `scroll`, `resize`, `fullscreenchange`), center overlay strictly inside the video box, add 3 backdrop themes (`glass`/`solid`/`outline`), and show a subtle hover reset-position button when dragged.

## Phase 2: Reusable React 19 + Tailwind v4 UI Kit & Popup Redesign
- `~ MODIFY` `tsconfig.json`, `eslint.config.mjs`, `.dependency-cruiser.cjs`, `scripts/build.mjs`: enable React JSX + Tailwind v4 for `src/ui/` only, ban raw `<select>` and `<input type="range">` outside `src/ui/components/**`, and keep `content-overlay.js` pure zero-React IIFE.
- `+ CREATE` `src/ui/lib/cn.ts` & `src/ui/styles/tokens.css`: Neutral Studio Light/Dark semantic tokens (`#0D9488` Teal primary, `#DC2626` destructive), `[hidden] { display: none !important; }`, and `prefers-reduced-motion`.
- `+ CREATE` `src/ui/components/button.tsx`, `inline-alert.tsx`, `segmented-group.tsx`, `select.tsx`: reusable custom UI primitives shared by Popup and M2–M4 Side Panel.
- `~ MODIFY` `popup.html`, `+ CREATE` `src/ui/popup/use-popup-session.ts`, `popup-app.tsx`, `main.tsx`, `- DELETE` legacy `src/ui/popup/popup.ts` & `popup.css`: rebuild Popup with custom searchable `<Select>`, `<SegmentedGroup>` for font size (`16`/`20`/`24`/`28`) & backdrop (`glass`/`solid`/`outline`), `<InlineAlert>`, and single-icon `<Button>`.

## Phase 3: Tests & Closure
- `~ MODIFY` `src/domain/__tests__/transcript-and-pcm.spec.ts`: cover sentence-boundary trimming and default backdrop settings.
- Run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, write `review.md`, and run `npx speckit-ai done`.
