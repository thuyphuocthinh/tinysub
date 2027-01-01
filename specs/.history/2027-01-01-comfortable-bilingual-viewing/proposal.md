# Proposal: comfortable bilingual viewing

> **Affects**: m6-readable-live-captions

## Why

Rà ngày 2027-01-01, bằng 24 đoạn lời nói đã ghi lại và ảnh chụp bản build 0.3.4 trên cảnh giả lập:

- **Hai dòng hay lệch nhau.** Trên video thật, dòng dịch còn nói về đoạn trước trong 24% thời gian với tiếng Anh, 22% Nhật, 41% Hàn, 27% Trung. Mỗi lần thường kéo dài 1 tới 2,2 giây.
- **Toàn màn hình thì chữ quá nhỏ.** Chữ cố định 20px: bằng 3,7% chiều cao của video cao 540px, nhưng chỉ còn 1,9% ở màn hình 1080p. Dòng dịch còn 1,6%.
- **Dòng dịch nhỏ hơn dòng gốc**, trong khi người Việt xem phim chủ yếu đọc dòng dịch.
- **Kiểu chữ viền khó đọc trên cảnh sáng**: viền chỉ 1px, chữ trắng lẫn vào nền.
- **Che phụ đề có sẵn của phim.** Kéo khung đi được, nhưng khoảng kéo tính bằng px nên qua toàn màn hình là lệch chỗ.

## What

Hai dòng khớp nhau hơn, chữ to theo khung video, dòng dịch nổi hơn dòng gốc, chữ viền rõ trên mọi cảnh, và vị trí đã kéo giữ đúng chỗ ở cả khung nhỏ lẫn toàn màn hình. Không thêm nút hay cài đặt nào, không dịch nhiều lần hơn.
