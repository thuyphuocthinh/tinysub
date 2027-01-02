# Tasks: m10 word lookup

## Phase 1: Setup

Đợt 1:

- [x] Kiểm tra điều khoản của dữ liệu Wiktionary, rồi viết script tạo gói từ điển
- [x] Biết phiên nói tiếng gì (đã có sẵn trong phiên, không phải sửa)

## Phase 2: Logic

Đợt 1:

- [x] Tách từ, tìm từ gốc, xếp nghĩa, lọc kết quả đánh dấu
- [x] Đọc gói từ điển theo chữ cái đầu
- [x] Bộ tra nghĩa trong câu, mở khi cần và bỏ kết quả đến trễ

Đợt 2, sau khi người dùng thử xong đợt 1:

- [x] Kho từ đã lưu, giới hạn số từ, xóa và hoàn tác

## Phase 3: UI / API

Đợt 1:

- [x] Từ bấm được trong câu, nút nghe lại ở mốc giờ, khung nghĩa nổi cạnh từ
- [x] Chữ tiếng Việt và tiếng Anh, ghi nguồn, cập nhật `README.md` và `docs/HOW-IT-WORKS.md`

Đợt 2:

- [x] Nút lưu từ, phần "Từ đã lưu", tải HTML và CSV

## Phase 4: Tests

Đợt 1:

- [x] Test tách từ, từ gốc, lọc kết quả, xếp nghĩa, tra nhanh nhiều từ liên tiếp
- [x] Chấm lại 100 từ mới lấy từ lời nói thật: 83 đúng
- [x] Chạy toàn bộ bước kiểm tra một lần và thử trên Chrome thật
- [x] Người dùng thử và xác nhận ổn

Đợt 2:

- [x] Nút phát âm, tệp Anki, nhập thử bằng thư viện Anki thật
- [x] Test kho từ, cửa sổ ẩn danh, tệp tải về
- [ ] Người dùng thử
