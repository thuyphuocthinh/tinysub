# Review: replay on embedded players

> **Target Spec:** `specs/active/replay-on-embedded-players/targets/m2-sidepanel-seek-bookmarks.md`
> **Feature Type:** UI + business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- Chọn trình phát và trang cần xin phép là logic thuần ở `src/domain/embedded-player.ts`.
- `player-bridge.js` chạy trong khung nhúng, chỉ đọc vị trí và tua video. Phụ đề vẫn do trang chính vẽ nên không hiện hai lần.
- Trang chính có video thì đi đường cũ; chỉ tìm trong khung nhúng khi trang chính không có.
- `optional_host_permissions` không hiện lúc cài. Mỗi lần chỉ xin đúng một trang, sau khi người dùng bấm.

## 5b. Test Review

- Test tự động: chọn khung lớn nhất đang phát, danh sách trang cần hỏi, không hỏi khi đã với tới video, tab không với tới được thì phụ đề vẫn chạy.
- Bản build thật trong Chrome chạy ẩn, video bắt đầu ở giữa (câu đầu nói ở giây 11,7):

| Trình phát | Mốc câu đầu | Bấm câu | Có hỏi xin phép |
|---|---|---|---|
| Nhúng cùng trang | 11,9 giây | Về đúng 11,9 giây | Không |
| Nhúng khác trang, chưa cho phép | Không tua được | Không tua | Có, đúng trang |
| Nhúng khác trang, đã cho phép | 11,9 giây | Về đúng 11,9 giây | Không |

### Giới hạn đã biết

- Chrome chạy ẩn không bấm được hộp hỏi quyền, nên trường hợp "đã cho phép" được thử bằng bản cấp quyền sẵn. Người dùng xác nhận ngày 2027-01-01 là đã tua được trên web phim thật.
- Khung nhúng hai lớp mới thử bằng extension mẫu, chưa thử trên bản thật. Có thể phải cho phép hai trang.
- Khung có địa chỉ chuyển hướng sang trang khác thì thông báo có thể ghi nhầm trang, cho phép xong vẫn không tua được.
- Câu ghi trước khi cho phép không tua được.

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Status | Notes |
|---|---|---|---|
| AC-1 | Side Panel và build | Pass | Thêm một tệp IIFE `player-bridge.js`. |
| AC-2 | Câu có mốc giờ | Pass | |
| AC-3 | Bấm để tua, ghim câu | Pass | |
| AC-4 | Xuất tệp | Pass | Không đổi. |
| AC-5 | Giao diện Side Panel | Pass | |
| AC-6 | Trình phát nhúng cùng trang | Pass | |
| AC-7 | Hỏi một lần cho trang khác | Pass | Người dùng đã thử trên web phim. |
| AC-8 | Sau khi trả lời | Pass | Người dùng đã tua được; chưa thử riêng trường hợp từ chối trên Chrome thật. |
| AC-9 | Không thêm quyền lúc cài | Pass | |
