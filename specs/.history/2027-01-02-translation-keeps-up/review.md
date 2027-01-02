# Review: translation keeps up

Mô phỏng ngày 2027-01-02 bằng đúng code của app trên 20 đoạn video YouTube đã ghi, mỗi tiếng 5 đoạn. Thời gian mỗi lần dịch giả định là 0,12 giây.

| Tiếng | Chậm thường gặp | Chậm trung bình | 10% chậm nhất | Dòng vừa hiện đủ đã biến mất trong 0,7 giây |
|---|---|---|---|---|
| Anh | 1,01 → 0,75 giây | 1,45 → 1,17 | 3,77 → 3,01 | 9% → 13% |
| Nhật | 1,12 → 0,92 giây | 1,02 → 0,88 | 2,20 → 2,20 | 10% → 10% |
| Hàn | 1,73 → 1,72 giây | 1,91 → 1,60 | 3,12 → 2,77 | 11% → 17% |
| Trung | 1,62 → 1,33 giây | 2,04 → 1,69 | 3,70 → 3,00 | 9% → 19% |

- Dòng gốc giống hệt trước ở cả 20 đoạn.
- Số lần sửa chữ gần như không đổi: Anh 46 → 47, các tiếng khác giữ nguyên.
- Đã thử thêm dịch sớm hơn một từ: tiếng Anh gần như không nhanh hơn, tiếng Nhật 0,92 → 0,25 giây, tiếng Hàn 1,72 → 1,32 giây, tiếng Trung không đổi. Chưa đưa vào app.
- **AC-10: Pass.** Câu đang hiện ở lại 0,5 tới 0,8 giây, trang sau của cùng một câu chờ 0,8 tới 1,5 giây.
- Người dùng đã dùng thử và báo "ổn hết rồi" ngày 2027-01-02; không ghi lại đã thử trên trang nào.
