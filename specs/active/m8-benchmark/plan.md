# Plan: m8 benchmark

1. `bench/lib`: tải câu mẫu FLEURS đã ghim phiên bản, đọc và ghi WAV, tính điểm, điều khiển Chrome chạy ẩn, in và lưu kết quả.
2. `bench/page`: trang chạy đúng bộ nhận diện, bộ dựng phụ đề và bộ gộp câu của app.
3. `bench/tasks`: các phép đo; riêng mốc thời gian chạy trên bản build thật, có tua và tạm dừng.
4. `bench/run.mjs`: chạy lần lượt để các phép đo không tranh máy của nhau.
