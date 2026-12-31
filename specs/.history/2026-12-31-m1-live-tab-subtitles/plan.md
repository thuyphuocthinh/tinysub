# Plan: m1-live-tab-subtitles

## 1. Technical Approach

Dựng hoàn chỉnh bản MVP Live Subtitles cho Chrome Extension MV3 với kiến trúc 4 lớp một chiều (`src/domain -> src/engine -> src/extension | src/ui`), không dùng framework nặng và bám sát `design-system/tinysub/MASTER.md` + `chrome-extensions/SKILL.md`:

- **Phase 1 (Đã hoàn tất setup nền):** Project scaffold, icon PNG thật (16/48/128), `public/manifest.json`, `public/pcm-passthrough.worklet.js`, `scripts/build.mjs` (2-pass Vite build: ESM cho extension pages/worker + IIFE cho `content-overlay.js`), `src/domain/*`, `src/engine/*`.
- **Phase 2 (`background.ts` + `offscreen.html` + `offscreen.ts`):**
  - `background.ts`: Service Worker giữ trạng thái tab đang bật (`TabSessionSnapshot`), quản lý vòng đời Offscreen Document (`chrome.offscreen.hasDocument` / `createDocument`), lấy `chrome.tabCapture.getMediaStreamId({ targetTabId })`, inject `content-overlay.js` on-demand bằng `chrome.scripting.executeScript`, dọn dẹp tự động khi tab bị đóng (`chrome.tabs.onRemoved`).
  - `offscreen.ts`: nhận `OFFSCREEN_START` → mở `navigator.mediaDevices.getUserMedia` với `chromeMediaSource: 'tab'` → nối song song `source.connect(audioContext.destination)` (giữ loa!) + `AudioWorkletNode` (`chrome.runtime.getURL('pcm-passthrough.worklet.js')`) → nạp runtime/model qua `asset-cache.ts` → chạy `new Worker(chrome.runtime.getURL('tinyasr-worker.js'), { type: 'module' })` → gửi `OFFSCREEN_SUBTITLE` & `OFFSCREEN_STATUS` về background.
- **Phase 3 (`content-overlay.ts` + `popup.html` + `src/ui/popup/*`):**
  - `content-overlay.ts`: Shadow DOM overlay tự đăng ký singleton trên `window`, lắng nghe `fullscreenchange` để tự gắn vào `document.fullscreenElement ?? document.body`, hỗ trợ kéo thả vị trí (pointer events + clamp trong viewport), cập nhật cỡ chữ tức thì, `aria-live="polite"`, tôn trọng `prefers-reduced-motion`.
  - `popup.html` + `popup.css` + `popup.ts`: UI tối giản phẳng theo `design-system/tinysub/MASTER.md` (Teal `#0D9488`, SVG icons chuẩn không emoji, `:focus-visible`, `<label>` đầy đủ, trạng thái loading gọn `"Đang tải…"` không lộ jargon kỹ thuật).
- **Phase 4 (Unit Tests + Full Verification + `Load unpacked` Smoke Check):**
  - Unit tests cho `pcm-resampler`, `transcript.store`, và `tinyasr-wasm.bridge`.
  - Chạy `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, `review.md`, `npx speckit-ai done`.

## 2. Dependencies & Risks

- **Chrome MV3 `tabCapture` audio constraint typing:** TypeScript `@types/chrome` chuẩn không định nghĩa thuộc tính legacy `mandatory.chromeMediaSource` trên `MediaTrackConstraints` — tách 1 helper nhỏ có kiểu tường minh `ChromeTabAudioConstraints` (0 `any`, 0 `@ts-ignore`).
- **Tab không hỗ trợ inject (`chrome://`, `chrome-extension://`, Chrome Web Store):** `background.ts` kiểm tra URL hoặc catch lỗi `chrome.scripting.executeScript` trả thông báo thân thiện (`"Trang này không hỗ trợ phụ đề trực tiếp."`).
- **Idempotent overlay injection:** `content-overlay.ts` gắn cờ singleton để nếu người dùng Bật → Tắt → Bật lại trên cùng 1 tab thì không tạo 2 overlay trùng nhau.
