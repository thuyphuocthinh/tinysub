# Proposal: m8 benchmark

> **Affects**:

## Why

Các script đo chất lượng nằm ngoài repo, mỗi lần đo một kiểu, nên không ai khác chạy lại được và không so được bản mới với bản cũ.

## What

Một lệnh `pnpm bench` đo bốn thứ trên cùng một bộ câu cố định: độ chính xác phần nghe, độ trễ phụ đề, mốc thời gian và chất lượng bản dịch. Kết quả mỗi phiên bản được lưu trong repo để so với bản trước.
