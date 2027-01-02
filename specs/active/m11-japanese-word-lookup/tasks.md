# Tasks: m11 japanese word lookup

## Phase 1: Setup

Đợt 1:

- [x] Đọc hết điều khoản của JMdict, rồi viết script tạo gói từ điển
- [x] Sửa mức 4 MB ở AC-8 của `m10-word-lookup`, vì gói cài có thêm từ điển tiếng Nhật

## Phase 2: Logic

Đợt 1:

- [x] Đưa dạng chia về từ gốc
- [x] Tìm từ từ chỗ bấm, chọn mục khi trùng chữ
- [x] Đọc gói từ điển theo phần, giữ lại phần đã đọc
- [x] Chọn nghĩa theo câu và dịch sang tiếng Việt

Đợt 2, sau khi người dùng thử xong đợt 1:

- [ ] Kho từ có tiếng và cách đọc, từ cũ vẫn đọc được

## Phase 3: UI / API

Đợt 1:

- [x] Câu tiếng Nhật bấm được từng từ, khung nghĩa có cách đọc và nghĩa tiếng Anh
- [x] Chữ tiếng Việt và tiếng Anh, ghi nguồn, cập nhật `README.md` và `docs/HOW-IT-WORKS.md`

Đợt 2:

- [ ] Nút lưu từ, nút phát âm, tải HTML, CSV và Anki cho tiếng Nhật

## Phase 4: Tests

Đợt 1:

- [x] Test dạng chia, chỗ bấm giữa từ, từ trùng chữ, tra nhanh nhiều từ liên tiếp
- [x] Đo lại tỉ lệ đúng từ gốc và cách đọc, chấm 100 từ mới lấy từ lời nói thật
- [x] Chạy toàn bộ bước kiểm tra một lần và thử trên Chrome thật
- [ ] Người dùng thử

Đợt 2:

- [ ] Test kho từ cũ và mới, tệp tải về, nhập thử bằng thư viện Anki thật
- [ ] Người dùng thử
