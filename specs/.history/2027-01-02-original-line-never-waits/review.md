# Review: original line never waits

- Đường đi của dòng gốc từ 0.3.3 tới 0.3.5 chỉ khác đoạn giữ dòng gốc. Bản sửa chọn chữ giống hệt 0.3.3.
- Mô phỏng trên 20 đoạn video thật, bằng mã của 0.3.5: 35% tới 44% số lần đổi chữ bị chậm hoặc bị bỏ qua; khi bị giữ thì trung bình 0,40 giây (Anh), 0,55 (Nhật), 0,71 (Hàn), 0,68 (Trung), tối đa 0,8.
- Đo trên bản build thật, 5 câu tiếng Anh, thời gian từ lúc bắt đầu nói tới lúc câu hiện: 0.3.3 là 1,19 và 1,58 giây ở hai lượt, 0.3.5 là 1,68 giây, bản sửa là 1,43 giây. Hai lượt của cùng bản 0.3.3 lệch nhau 0,4 giây nên số đo này không đủ để kết luận.
- Đổi lại, hai dòng lệch câu nhiều hơn 0.3.5, trở về mức trước đó: Anh 24%, Nhật 22%, Hàn 41%, Trung 27% thời gian. Dòng dịch cũ vẫn mờ đi sau 0,8 giây.
- 215 test, kiến trúc, kiểu dữ liệu, lint, hygiene và build đều qua.
- Người dùng xem lại ngày 2027-01-01: phụ đề đã nhanh lại, nhưng dòng dịch không đổi cùng lúc với dòng gốc.
- **AC-12: Pass.** Dòng gốc hiện câu mới ngay; dòng dịch cũ mờ đi sau 0,8 giây.
