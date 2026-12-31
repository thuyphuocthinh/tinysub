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

## 2026-12-31 · m5-ux-reliability

- Phần tử gắn vào trong `<video>`, iframe hoặc host của Shadow DOM không được vẽ. Khung phụ đề phải nằm ở lớp trên cùng (Popover API) và mở lại mỗi lần fullscreen đổi.
- Chrome chỉ nhận chuột bên trong phần tử fullscreen, nên ưu tiên đặt khung trong đó và chỉ đưa ra `body` khi nó không được vẽ.
- Một số trình phát chỉ phát `webkitfullscreenchange`, nên phải nghe cả hai sự kiện.
- Stream ID của tabCapture hết hạn sau vài giây: phải mở âm thanh ngay, trước khi tải tài nguyên, nếu không lần tải đầu trên mạng chậm sẽ lỗi.
- Service worker có thể ngủ khi video im lặng lâu, nên offscreen phải nhắn định kỳ cho nó khi phiên đang chạy.
- State của một tab trong Side Panel mất khi component bị gỡ. Việc chạy lâu phải giữ component và chỉ ẩn đi.
- Chrome chạy ẩn không gửi được phím tắt của extension, nên phần này luôn cần người bấm thử.
