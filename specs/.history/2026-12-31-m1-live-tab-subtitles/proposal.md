# Proposal: m1-live-tab-subtitles

> **Affects**: m1-live-tab-subtitles

## Why

Người xem video, bài giảng hoặc cuộc họp trực tuyến trên Chrome/Edge cần phụ đề tự động theo thời gian thực chạy cục bộ hoàn toàn trên thiết bị (miễn phí, không gửi âm thanh lên đám mây, nhẹ RAM/CPU không cần WebGPU) và hoạt động ổn định cả ở chế độ toàn màn hình.

## What

- Thiết lập dự án Chrome Extension Manifest V3 độc lập (Vite + TypeScript strict + ESLint + Dependency-Cruiser + Design System `ui-ux-pro-max`).
- Triển khai tầng `domain/` thuần TypeScript (`tinyasr.types.ts`, `pcm-resampler.ts`, `transcript.store.ts`) và tầng `engine/` (`tinyasr-wasm.bridge.ts`, `asset-cache.ts`, `tinyasr.worker.ts`) chạy single-thread TinyASR WASM + Silero VAD + Cache API.
- Triển khai `background.ts` (service worker điều phối `tabCapture` + injection on-demand qua `activeTab`/`scripting`), `offscreen.ts` (bắt âm thanh tab kèm nối loa `audioContext.destination`), `content-overlay.ts` (Shadow DOM overlay kéo thả + bám `fullscreenElement`), và `popup` gọn nhẹ theo `design-system/tinysub/MASTER.md`.
