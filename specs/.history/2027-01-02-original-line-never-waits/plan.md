# Plan: original line never waits

1. `bilingual-sync.ts` chỉ còn tính lúc nào làm mờ dòng dịch, không giữ dòng gốc.
2. `content-overlay.ts` luôn vẽ dòng gốc mới nhất.
3. Đo thời điểm từng dòng hiện trên ba bản build 0.3.3, 0.3.5 và bản sửa, cùng một đoạn tiếng.

## Alternatives

- Giảm thời gian chờ còn 0,3 giây: vẫn chậm, mà bản dịch thường chưa kịp tới nên ít lợi.
- Làm mờ dòng dịch ngay khi sang câu: dòng dịch chớp ở mỗi câu.
