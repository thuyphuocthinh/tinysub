# Plan: m6 readable live captions

1. `src/domain`: `caption-tokens` (tách từ, dấu câu), `open-word-stabilizer` (giữ từ chưa chắc), `live-caption` (một câu, một trang), `caption-pipeline` (ghép lại).
2. `offscreen-runner` dùng pipeline cho phụ đề và cho bộ dịch; `cue-builder` tách theo câu; `session-store` tính mốc từng câu.
3. Overlay còn một dòng phụ đề gốc; popup ẩn lựa chọn AI khi không dùng được.
4. Engine: chốt ngôn ngữ thận trọng hơn, tệp dùng beam 4.
5. Đo lại bằng luồng nhận diện đã ghi và extension thật trong Chrome chạy ẩn.
