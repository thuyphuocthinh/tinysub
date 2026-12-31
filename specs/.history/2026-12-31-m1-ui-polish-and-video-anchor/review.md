# Review: m1-ui-polish-and-video-anchor

## 5a. Code Review

- **Architecture & Boundary Enforcement (`pnpm arch`):** Passed with 0 violations across 25 modules / 45 dependencies. `src/domain/` remains pure TypeScript, `src/extension/` and `src/engine/` are blocked from importing `react`/`react-dom`/`lucide-react`, keeping `dist/content-overlay.js` as an 8.14 kB self-contained zero-React IIFE.
- **Custom UI Library & ESLint Guardrail:** Built reusable React 19 + Tailwind CSS v4 primitives under `src/ui/components/` (`Button`, `InlineAlert`, `SegmentedGroup`, `Select` + `SelectPopover`) with Neutral Studio Light/Dark tokens (`tokens.css`, WCAG AA >= 4.5:1 contrast with `#0F766E` / `#DC2626`), keyboard accessibility, `focus-visible` rings, `prefers-reduced-motion` support, and ESLint `no-restricted-syntax` banning raw `<select>` and `<input type="range">` outside `src/ui/components/**`.
- **Video-Anchored Overlay & Sentence-Boundary Wrapping:** `src/extension/content-overlay.ts` + `overlay-styles.ts` anchor strictly to the active `<video>` bounding rect via `ResizeObserver`, passive `scroll`/`resize`, and `fullscreenchange`, support 3 backdrop themes (`glass`/`solid`/`outline`), and include a hover reset-position button (`ts-reset`). `src/domain/transcript.store.ts` aligns committed text to recent sentence boundaries (`.`, `?`, `!`, `。`, `？`, `！`).
- **Clean Code & Hygiene:** Zero `any`, `@ts-ignore`, `eslint-disable`, `!`, nested ternaries, or multiline ternaries; all files <= 350 lines and all functions <= 60 lines (`npx speckit-ai hygiene` passed with 0 errors and 0 warnings).

## 5b. Test Review

- `pnpm test` (`vitest run`): 2 test files / 7 tests passed.
- Covered `Pcm16kResampler` downsampling/flushing/validation, `TinyAsrWasmBridge` init/stream/memory teardown, `buildSubtitleDisplay` streaming + sentence-boundary tail trimming (`findSentenceAlignedTail`), `DEFAULT_SETTINGS.backdrop`, and `LANGUAGE_PACKS` badge integrity.

## 5e. Summary & Requirements Traceability Matrix

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | Strict unidirectional architecture, zero React outside `src/ui/`, MV3 manifest & pure IIFE `content-overlay.js` | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm build` | Pass | 25 modules, 0 violations; `dist/content-overlay.js` is 8.14 kB pure IIFE |
| AC-2 | On-demand TinyASR WASM engine & Cache API persistence | `src/engine/__tests__/tinyasr-wasm.bridge.spec.ts` + verified build | Pass | Unchanged verified engine contract |
| AC-3 | Tab audio capture without muting speakers & clean teardown | `src/extension/background.ts` & `offscreen.ts` verified | Pass | `UPDATE_SETTINGS` persists & forwards `backdrop` + `fontSizePx` |
| AC-4 | Video-anchored Shadow DOM overlay, sentence-aware wrap, 3 backdrops, hover reset button | `content-overlay.ts`, `overlay-styles.ts`, `transcript-and-pcm.spec.ts` | Pass | Anchored via `ResizeObserver` + passive `scroll`/`resize` + `fullscreenchange`; sentence trim unit tested |
| AC-5 | Reusable custom Popup UI (zero raw `<select>`/`<input type="range">`), single action icon, plain `"Đang tải…"` copy | `src/ui/components/*`, `src/ui/popup/*`, `eslint.config.mjs`, `tokens.css` | Pass | ESLint blocks raw controls; `ActionButtonContent` renders strictly one Lucide icon (`Play` or `Square`) |

### Lessons Learned

- Pin `@vitejs/plugin-react` to `^4.4.1` when using Vite 6 (`v6` requires Vite 8); always run `pnpm peers check` after adding Vite plugins.
- In React 19 state updates (`updateSettings`), never read a mutable variable assigned inside a `setState` updater callback because automatic batching may defer updater execution — maintain a synced `useRef` when sending the next state immediately to `chrome.runtime.sendMessage`.
- Enforce zero React imports outside `src/ui/` in `.dependency-cruiser.cjs` and keep Vite Pass 2 (`content-overlay.ts`) plugin-free so extension UIs can use React 19 + Tailwind v4 while injected content scripts remain tiny pure IIFEs (~8 kB).
- Keep `[hidden] { display: none !important; }` in both Shadow DOM (`overlay-styles.ts`) and extension stylesheets (`tokens.css`) and use conditional JSX rendering so mutually exclusive icons can never overlap.
