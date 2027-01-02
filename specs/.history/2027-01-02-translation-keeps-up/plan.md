# Plan: translation keeps up

Tách mức giữ trong `src/domain/translation-pacer.ts` thành hai loại: sang trang sau của cùng câu, và sang câu khác. Có bản dịch của câu sau nghĩa là dòng gốc đã sang câu đó rồi.

## Alternatives

Đã mô phỏng trên 20 đoạn video thật, bốn tiếng:

- Giữ tối đa 0,6 giây: nhanh thêm 0,03–0,1 giây nhưng số dòng vừa hiện đủ đã biến mất tăng từ 10–19% lên 29–60%.
- Giữ tối đa 1 giây: chậm hơn mức 0,8 giây 0,04–0,1 giây.
- Cho dòng gốc chờ: người dùng đã thấy chậm và không thích.
