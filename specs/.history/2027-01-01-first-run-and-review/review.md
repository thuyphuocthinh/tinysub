# Review: first run and review

Ngày đo: 2027-01-01, bản build từ nhánh `main` cộng thay đổi của spec này.

## Ghim câu (m2 AC-10)

Mô phỏng bằng chính mã của app trên các đoạn đã ghi, cứ 0,5 giây bấm ghim một lần, khoảng 700 lần mỗi tiếng:

| Tiếng | Trước | Sau |
| :--- | :--- | :--- |
| Anh | 6% đúng | 99% đúng |
| Nhật | 31% đúng | 98% đúng |
| Hàn | 6% đúng | 96% đúng |
| Trung | 9% đúng | 99% đúng |

Phần còn sai chủ yếu là lúc câu mới hiện vài chữ và các chữ đó bị bộ nhận diện sửa hẳn.

## Chạy như người mới trên hồ sơ Chrome trắng

- m3 AC-6: Popup đặt sẵn Tiếng Việt. Video tiếng Anh, đóng Popup ngay sau khi bấm Bật: 31 giây có chữ gốc, 34 giây có bản dịch, tính cả thời gian tải gói.
- m3 AC-7: video tiếng Nhật: lời nhắc hiện sau khoảng 2 giây, Popup tự mở lại. Bấm tải rồi đóng Popup ngay, khoảng 21 giây sau bản dịch tự hiện.
- m2 AC-3, AC-10: `Alt+B` lúc câu còn đang nói, đúng câu đó được ghim khi lưu.
- m2 AC-11: lọc câu đã ghim trong phiên cũ, mở lại đúng địa chỉ video.
- m2 AC-12: trang ôn xuất đúng 3 câu đã ghim, mở được bằng trình duyệt.

## Giới hạn đã biết

- Chưa thử trong trình duyệt: không mở Popup khi toàn màn hình (chỉ có test), và người mới dùng Chrome tiếng Anh.
- Người dùng đồng ý đóng spec ngày 2027-01-01 nhưng chưa báo đã tự thử trên web phim.
- Trang ôn chỉ có chữ, không có âm thanh.

## Kiểm tra tự động

Kiến trúc, kiểu dữ liệu, lint, hygiene, build và 216 test đều qua.

## Đối chiếu tiêu chí

| Tiêu chí | Nội dung | Kết quả | Ghi chú |
| :--- | :--- | :--- | :--- |
| m2 AC-1 | Side Panel và bản build | Pass | Không đổi. |
| m2 AC-2 | Câu có mốc giờ, lưu theo phiên | Pass | Không đổi. |
| m2 AC-3 | Bấm câu để tua, `Alt+B` | Pass | Ghim câu đang hiện thay vì câu vừa lưu. |
| m2 AC-4 | Xuất `.srt`, `.vtt`, `.md` | Pass | Không đổi. |
| m2 AC-5 | Tìm, lọc trong Side Panel | Pass | Không đổi. |
| m2 AC-6 | Nghe lại với trình phát cùng trang | Pass | Không đổi. |
| m2 AC-7 | Xin phép một lần với trang khác | Pass | Không đổi. |
| m2 AC-8 | Sau khi trả lời | Pass | Không đổi. |
| m2 AC-9 | Không thêm quyền lúc cài | Pass | Manifest không đổi. |
| m2 AC-10 | Ghim câu đang hiện | Pass | Đúng 96% tới 99% theo mô phỏng; phần còn lại có thể ghim nhầm câu bên cạnh. |
| m2 AC-11 | Ôn lại phiên cũ | Pass | Đã thử trên bản build. |
| m2 AC-12 | Trang ôn song ngữ | Pass | Đã thử trên bản build; không script, không tải từ mạng. |
| m3 AC-1 | Cài đặt song ngữ | Pass | Mặc định dịch sang ngôn ngữ giao diện. |
| m3 AC-2 | Nhận diện ngôn ngữ trên máy | Pass | Không đổi. |
| m3 AC-3 | Dịch trên máy, không chặn lúc bật | Pass | Chọn sẵn ngôn ngữ cũng không còn phải chờ gói dịch. |
| m3 AC-4 | Bản dịch ở video, Side Panel, tệp xuất | Pass | Không đổi. |
| m3 AC-5 | Giao diện dùng chung, mã sạch | Pass | Hygiene không cảnh báo. |
| m3 AC-6 | Dịch ngay từ lần bấm đầu | Pass | Đã thử với Chrome tiếng Việt. |
| m3 AC-7 | Thiếu gói dịch phải báo | Pass | Đã thử với video tiếng Nhật. |
