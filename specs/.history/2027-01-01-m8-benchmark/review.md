# Review: m8 benchmark

## Code Review

- **AC-1, AC-3**: `bench/run.mjs` chạy từng mục theo tên và lưu kết quả theo phiên bản; số câu khác mặc định thì không lưu.
- **AC-2**: trang đo nhập thẳng code trong `src`; phép đo mốc thời gian chạy trên bản build.
- **AC-4**: tốc độ máy được đo trước và sau mỗi lần đo độ trễ.
- **AC-5**: mọi thứ tải về nằm trong `.bench-cache/`, đã có trong `.gitignore`.
- **AC-6**: `translation-ai` chỉ chạy khi gọi tên.
- **AC-7**: mục `video` và `hard-audio` dùng 40 đoạn video có giấy phép mở, nhạc nền và tiếng ồn MUSAN.
- **AC-8**: mục `live-translation` chấm trên các dòng đã hiện, kể cả khi dòng được chia trang.

## Test Review

- `bench/lib/bench-lib.spec.mjs` có test cho phần tính điểm, đọc âm thanh, so sánh phiên bản và cách đọc nhiều trang.
- Đã chạy trọn bộ và lưu mốc ở `bench/results/0.3.2.json`.

## Lessons

- Tốc độ máy thay đổi theo thời điểm, nên độ trễ chỉ so được khi đo bản cũ và mới liền nhau.
- Điểm so mặt chữ (chrF) không thấy được lỗi sai nghĩa. Thay đổi về nghĩa phải chấm theo nghĩa.
- Phụ đề mẫu của video có thể chứa câu không ai nói; phải nghe thử trước khi đưa vào bộ đo.

## Known Gaps

- Mốc 0.3.2 được đo trước khi sửa mất lời tiếng Nhật. Chưa chạy trọn bộ cho bản 0.3.3.
