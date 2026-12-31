# Review: m5 ux reliability

> **Target Spec:** `specs/active/m5-ux-reliability/targets/m5-ux-reliability.md`
> **Feature Type:** UI + business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- Logic thuần (lịch sử, tiến độ tải, thông báo lỗi) nằm ở `src/domain`, không phụ thuộc Chrome hay React.
- `background.ts` và `offscreen.ts` được tách thành `session-controller.ts`, `transcript-recorder.ts`, `offscreen-runner.ts`; `sidepanel-app.tsx` tách thêm `transcript-viewport.tsx`.
- Không thêm quyền mới trong manifest. Lịch sử chỉ lưu trên máy; phiên ẩn danh không ghi xuống ổ đĩa.
- `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `speckit-ai hygiene`, `speckit-ai lint`: đạt.

## 5b. Test Review

- `pnpm test`: đạt toàn bộ. Danh sách ca kiểm thử ở `test-cases.md`.
- Chạy extension thật trong Chrome 159 chạy ẩn, giọng đọc tiếng Anh do máy tạo: chờ tiếng nói, tự nhận diện, đổi ngôn ngữ, chuyển tab, cất lịch sử, tiến độ tải lần đầu, di chuyển khung bằng phím mũi tên, nhớ vị trí sau khi tải lại trang.

- Fullscreen: thử 6 kiểu trình phát giả lập trong Chrome chạy ẩn, phụ đề hiện đủ cả 6.
- Người dùng xác nhận ngày 2026-12-31 trên Chrome thật: fullscreen, phím tắt `Alt+Shift+S`, bật dịch trên video thật (Nhanh và AI), chuyển tab khi đang tạo phụ đề từ tệp.

### Giới hạn đã biết

- Khi chính thẻ `<video>`, iframe hoặc Shadow DOM fullscreen, phụ đề hiện nhưng không kéo được khung vì Chrome chặn chuột bên ngoài phần tử fullscreen.
- Chưa thử với trình đọc màn hình thật; mới kiểm tra thuộc tính trong DOM.

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Status | Notes |
|---|---|---|---|
| AC-1 | Giữ lịch sử khi bật lại | Pass | |
| AC-2 | Xoá có hoàn tác | Pass | Gồm xoá từng phiên trước. |
| AC-3 | Trạng thái chờ tiếng nói | Pass | |
| AC-4 | Chữ mới nhất luôn nhìn thấy | Pass | Đo trên 9 tổ hợp cỡ chữ và bề rộng video. |
| AC-5 | Tự ẩn khi im lặng | Pass | |
| AC-6 | Đổi ngôn ngữ khi đang chạy | Pass | |
| AC-7 | Nhắc khi phụ đề đang ẩn | Pass | |
| AC-8 | Báo khi chạy ở tab khác | Pass | |
| AC-9 | Nhanh và AI dễ hiểu | Pass | Người dùng đã thử cả Nhanh và AI. |
| AC-10 | Lỗi đúng ngôn ngữ, có cách xử lý | Pass | |
| AC-11 | Phím tắt bật/tắt | Pass | Người dùng đã nhấn thử trên Chrome thật. |
| AC-12 | Báo rõ lần tải đầu | Pass | Ở Auto, thanh có thể hiện hai lần: phần nhận diện rồi gói ngôn ngữ. |
| AC-13 | Side Panel gọn | Pass | Ba tab ngang hàng, chuyển tab không mất tệp. |
| AC-14 | Dễ tiếp cận, nhớ vị trí | Pass | Chưa thử với trình đọc màn hình thật. |

### Lessons Learned

- Phần tử gắn vào trong `<video>`, iframe hoặc host của Shadow DOM không được vẽ. Khung phụ đề phải nằm ở lớp trên cùng (Popover API) và mở lại mỗi lần fullscreen đổi.
- Chrome chỉ nhận chuột bên trong phần tử fullscreen, nên ưu tiên đặt khung trong đó và chỉ đưa ra `body` khi nó không được vẽ.
- Một số trình phát chỉ phát `webkitfullscreenchange`, nên phải nghe cả hai sự kiện.
- Stream ID của tabCapture hết hạn sau vài giây: phải mở âm thanh ngay, trước khi tải tài nguyên, nếu không lần tải đầu trên mạng chậm sẽ lỗi.
- Service worker có thể ngủ khi video im lặng lâu, nên offscreen phải nhắn định kỳ cho nó khi phiên đang chạy.
- State của một tab trong Side Panel mất khi component bị gỡ. Việc chạy lâu phải giữ component và chỉ ẩn đi.
- Chrome chạy ẩn không gửi được phím tắt của extension, nên phần này luôn cần người bấm thử.
