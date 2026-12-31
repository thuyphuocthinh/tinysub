# Lessons: m2-sidepanel-seek-bookmarks

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m2-sidepanel-seek-bookmarks

- Serialize `chrome.storage.session` read-modify-write updates through a tiny promise queue (`enqueue`) in `session-store.ts` so rapid back-to-back ASR commits cannot clobber each other.
- Enforce `no-restricted-syntax` in ESLint banning raw `<button>`, `<input>`, and `<select>` outside `src/ui/components/**` so shared primitives (`Button`, `SearchInput`, `Select`, `SegmentedGroup`, `StatusPill`, `EmptyState`) are guaranteed to be reused across Popup, Side Panel, and future surfaces.
- Pass active tab `title` from Popup's `chrome.tabs.query` in `START_TAB_SUBTITLES` and export files via client-side `Blob` URLs to keep MV3 manifest permissions minimal (no `"tabs"`, `"downloads"`, or `"<all_urls>"`).
- Pre-query `windowId` on Popup mount so `chrome.sidePanel.open({ windowId })` executes synchronously inside the click handler without losing the transient MV3 user gesture.

## 2026-12-31 · m5-ux-reliability

- Phần tử gắn vào trong `<video>`, iframe hoặc host của Shadow DOM không được vẽ. Khung phụ đề phải nằm ở lớp trên cùng (Popover API) và mở lại mỗi lần fullscreen đổi.
- Chrome chỉ nhận chuột bên trong phần tử fullscreen, nên ưu tiên đặt khung trong đó và chỉ đưa ra `body` khi nó không được vẽ.
- Một số trình phát chỉ phát `webkitfullscreenchange`, nên phải nghe cả hai sự kiện.
- Stream ID của tabCapture hết hạn sau vài giây: phải mở âm thanh ngay, trước khi tải tài nguyên, nếu không lần tải đầu trên mạng chậm sẽ lỗi.
- Service worker có thể ngủ khi video im lặng lâu, nên offscreen phải nhắn định kỳ cho nó khi phiên đang chạy.
- State của một tab trong Side Panel mất khi component bị gỡ. Việc chạy lâu phải giữ component và chỉ ẩn đi.
- Chrome chạy ẩn không gửi được phím tắt của extension, nên phần này luôn cần người bấm thử.

## 2026-12-31 · m6-readable-live-captions

- Bật cách ly trang (COOP và COEP) để chạy nhiều luồng làm offscreen không dùng được stream ID do background lấy, nên phím tắt không thu được âm. Muốn thử lại phải giải quyết việc này trước.
- ASR luôn thêm dấu chấm tạm ở cuối phần đang đoán. Chỉ coi là hết câu khi còn từ phía sau hoặc khi câu đã được chốt.
- Tiếng Nhật được trả về thành một "từ" dài cả câu, nên phải tự tách từ trước khi so sánh hay chia trang.
- Khi giữ chữ lại cho ổn định phải đo cả độ trễ từng từ trên bản một luồng, không chỉ đếm số lần chữ bị sửa.
- Tìm kỹ (beam 4) tăng gấp đôi độ trễ của phụ đề trực tiếp, và gợi ý bằng tiêu đề không có tác dụng với beam 1.
- Gộp âm thanh đang chờ không giúp bộ nhận diện chạy kịp hơn vì nó vẫn đoán đủ số lần.
