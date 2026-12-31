# Plan: m5 ux reliability

## Approach

### Đợt 1

- **AC-1 Lịch sử.** Nguyên nhân: `beginCapturePipeline` gọi `resetSessionTranscript`, luôn ghi `cues: []`. Sửa: thêm `src/domain/transcript-history.ts` (hàm thuần) với `toVideoKey(url)`, `resumeOrArchive(current, incoming, history)`, `upsertCueByTime(cues, cue)`. Bản ghi thêm `videoKey` và `startedAt`; bản ghi cũ thiếu trường này được coi là video khác. Phiên đang chạy vẫn ở `storage.session`, chỉ chép sang `storage.local` khi dừng, khi đổi video và tối đa 10 giây một lần để không ghi đĩa theo từng câu.
- **AC-2 Hoàn tác.** `CLEAR_TRANSCRIPT` chuyển các câu sang khoá tạm trong `storage.session` rồi mới làm trống; thêm `RESTORE_TRANSCRIPT` ghép lại với câu mới. Cả hai chạy trong hàng đợi `enqueue` có sẵn.
- **AC-3 Chờ tiếng nói.** Nguyên nhân: `startAutoDetectMode` giữ `loading` cho tới khi có ngôn ngữ. Sửa: thêm trạng thái `detecting` vào `SubtitleSessionStatus`, gửi ngay sau `detect_start`; `isRunningOnTab` và `StatusPill` coi đây là đang chạy.
- **AC-4 Không cắt chữ mới.** Có hai nguyên nhân: khung `position: fixed` chỉ có `left` nên bị bó còn nửa màn hình (đo được 632px), và `-webkit-line-clamp` cắt phần cuối. Sửa: `width: max-content`, bọc nội dung trong một phần tử con và neo xuống đáy bằng `flex-direction: column; justify-content: flex-end; overflow: hidden`, tối đa 2 dòng gốc và 3 dòng dịch. Đã thử mẫu trên Chrome: 9/9 tổ hợp hiện đủ từ mới nhất, bản hiện tại 1/9 với câu gốc.
- **AC-5 Tự ẩn.** Overlay so nội dung mới với nội dung đang hiện, chỉ đếm lại 5 giây khi có thay đổi, vì ASR có thể gửi sự kiện trùng lúc im lặng. Kiểm tra `media.paused` trước khi ẩn. Khi ẩn thì trả kích thước khung đang giữ.

### Đợt 2

- **AC-6 Đổi ngôn ngữ.** Thêm `OFFSCREEN_SET_LANGUAGE`. Offscreen giữ nguyên `capture`, làm trống trạng thái câu đang nghe, gọi `ensureModel` rồi gửi lệnh `start` (hoặc `detect_start` với Auto). Dùng số thứ tự để bỏ kết quả cũ khi đổi liên tiếp.
- **AC-7 Phụ đề ẩn.** Dùng lại `InlineAlert` khi `displayMode === 'hidden'` và đang chạy.
- **AC-8 Tab khác.** `TabSessionSnapshot` thêm `tabTitle`. Popup dùng `chrome.tabs.update` và `chrome.windows.update` để chuyển tab.
- **AC-9 Nhanh/AI.** Tăng `InlineSegmentedSwitch` lên 28px; dòng giải thích lấy từ `translationMode` và `translationEngine` có sẵn.
- **AC-10 Lỗi.** Thay `errorMessage: string` bằng `errorCode`; `i18n` ánh xạ mã sang câu thông báo và bước xử lý.
- **AC-11 Phím tắt.** Thêm lệnh `toggle-subtitles` trong manifest, dùng lại `startTabSubtitles` và `stopTabSubtitles`. Mô tả phím tắt chuyển sang `_locales`.

### Đợt 3

- **AC-12 Tiến độ.** `fetchCachedBuffer` đọc luồng tải và báo tỉ lệ 0–1; giao diện chỉ vẽ thanh. Không có `Content-Length` thì báo `null`.
- **AC-13 Side Panel.** Gộp bộ lọc và nút ẩn/hiện; `CueCard` bỏ phụ thuộc `displayMode`.
- **AC-14 Tiếp cận.** Đậm màu `--ink-muted` (hiện 4,34:1 và 3,86:1 trên hai nền xám) và màu hover của nút chính ở giao diện tối (3,74:1). Bỏ `aria-live` khỏi `.ts-box`, đặt vào `.ts-status`. Vị trí khung lưu trong `storage.local`.

## New files

- `src/domain/transcript-history.ts`: nhận diện video, tiếp tục/cất phiên, thay câu trùng thời gian.
- `src/extension/overlay-drag.ts`: kéo bằng chuột, di chuyển bằng phím và nhớ vị trí, tách từ `content-overlay.ts`.
- `src/extension/session-controller.ts`: bật, dừng và đổi ngôn ngữ, tách từ `background.ts`.
- `src/domain/i18n-session.ts`, `src/domain/session-error.ts`: chữ VI/EN của phiên chạy, mã lỗi và bước xử lý.
- `src/extension/offscreen-runner.ts`: tách từ `offscreen.ts`; mở âm thanh trước khi tải gói vì mã thu âm hết hạn sau vài giây.
- `src/ui/popup/{popup-notices,popup-footer}.tsx`, `popup-session-io.ts`: tách từ Popup.
- `src/ui/sidepanel/session-history.tsx`: danh sách phiên trước.
- `public/_locales/{vi,en}/messages.json`: mô tả phím tắt.
- `src/domain/download-progress.ts`, `src/ui/components/download-notice.tsx`: gộp các chặng tải thành một thanh.
- `src/ui/sidepanel/transcript-viewport.tsx`: tách từ `sidepanel-app.tsx`.
- Test: `transcript-history`, `session-store`, `overlay-idle`, `offscreen-runner`, `offscreen-worker`, `session-controller` (`.spec.ts`).

## Modified files

- `src/domain/tinyasr.types.ts`, `src/domain/i18n.ts`: trạng thái, thông điệp và chữ mới.
- `src/extension/{background,session-store,offscreen,tab-bridge,content-overlay,overlay-dom,overlay-styles}.ts`: hành vi của AC-1 đến AC-8, AC-10, AC-11, AC-14.
- `src/engine/asset-cache.ts`: báo tiến độ tải.
- `src/ui/popup/{popup-app.tsx,use-popup-session.ts}`: AC-3, AC-6 đến AC-12.
- `src/ui/sidepanel/*`, `src/ui/components/{segmented-group,status-pill}.tsx`, `src/ui/styles/tokens.css`: AC-1 đến AC-3, AC-7, AC-9, AC-13, AC-14.
- `public/manifest.json`: lệnh phím tắt và `default_locale`; không thêm quyền.

## Dependencies

Không có.

## Risks & Mitigations

- **Phím tắt có thể không được Chrome cấp quyền thu âm như khi mở Popup:** thử trên Chrome thật ngay đầu Đợt 2. Nếu không được, phím tắt chỉ mở Popup.
- **Trang chuyển video mà không tải lại (như YouTube):** so `videoKey` mỗi khi ghi câu và tách phiên khi khoá đổi.
- **`background.ts` (348 dòng) và `content-overlay.ts` (347 dòng) sát giới hạn 350:** tách file trước khi thêm tính năng.
- **Đầy bộ nhớ `storage.local`:** giới hạn 10 phiên; nếu ghi lỗi thì vẫn giữ phiên hiện tại và báo người dùng.
- **Bỏ khoá ô ngôn ngữ gây khởi động lại chồng nhau:** số thứ tự huỷ yêu cầu cũ, có test đổi liên tiếp.
