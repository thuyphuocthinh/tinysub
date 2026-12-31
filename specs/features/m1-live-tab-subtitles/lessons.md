# Lessons: m1-live-tab-subtitles

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m1-live-tab-subtitles

- Always compile MV3 `content-overlay.ts` in a dedicated IIFE pass (`scripts/build.mjs`) so `chrome.scripting.executeScript` never hits ESM chunk-import failures on arbitrary websites.
- Always wrap `chrome.tabCapture.getMediaStreamId` in a typed Promise helper checking `chrome.runtime.lastError` to satisfy `@types/chrome` strict typing cleanly without `any`.
- On `SVGSVGElement`, use `toggleAttribute('hidden', flag)` instead of `.hidden` to keep strict DOM typings error-free.

## 2026-12-31 · m1-ui-polish-and-video-anchor

- Pin `@vitejs/plugin-react` to `^4.4.1` when using Vite 6 (`v6` requires Vite 8); always run `pnpm peers check` after adding Vite plugins.
- In React 19 state updates (`updateSettings`), never read a mutable variable assigned inside a `setState` updater callback because automatic batching may defer updater execution — maintain a synced `useRef` when sending the next state immediately to `chrome.runtime.sendMessage`.
- Enforce zero React imports outside `src/ui/` in `.dependency-cruiser.cjs` and keep Vite Pass 2 (`content-overlay.ts`) plugin-free so extension UIs can use React 19 + Tailwind v4 while injected content scripts remain tiny pure IIFEs (~8 kB).
- Keep `[hidden] { display: none !important; }` in both Shadow DOM (`overlay-styles.ts`) and extension stylesheets (`tokens.css`) and use conditional JSX rendering so mutually exclusive icons can never overlap.
