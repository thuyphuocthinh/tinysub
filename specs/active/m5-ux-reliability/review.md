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

### Chưa kiểm chứng

- Nhấn phím tắt `Alt+Shift+S` thật (Chrome chạy ẩn không gửi được phím tắt của extension).
- Video thật, và bật dịch (Nhanh hoặc AI) trong lần chạy extension thật.
- Trình đọc màn hình thật; mới kiểm tra thuộc tính trong DOM.

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Status | Notes |
|---|---|---|---|
| AC-1 | Giữ lịch sử khi bật lại | Pass | |
| AC-2 | Xoá có hoàn tác | Pass | |
| AC-3 | Trạng thái chờ tiếng nói | Pass | |
| AC-4 | Chữ mới nhất luôn nhìn thấy | Pass | Đo trên 9 tổ hợp cỡ chữ và bề rộng video. |
| AC-5 | Tự ẩn khi im lặng | Pass | |
| AC-6 | Đổi ngôn ngữ khi đang chạy | Pass | |
| AC-7 | Nhắc khi phụ đề đang ẩn | Pass | |
| AC-8 | Báo khi chạy ở tab khác | Pass | |
| AC-9 | Nhanh và AI dễ hiểu | Pass | Chưa chạy AI thật. |
| AC-10 | Lỗi đúng ngôn ngữ, có cách xử lý | Pass | |
| AC-11 | Phím tắt bật/tắt | Pending | Code xong; chờ người dùng nhấn thử trên Chrome thật. |
| AC-12 | Báo rõ lần tải đầu | Pass | Ở Auto, thanh có thể hiện hai lần: phần nhận diện rồi gói ngôn ngữ. |
| AC-13 | Side Panel gọn | Pass | |
| AC-14 | Dễ tiếp cận, nhớ vị trí | Pass | Chưa thử với trình đọc màn hình thật. |
