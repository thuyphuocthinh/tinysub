# Plan: keep every spoken sentence

1. `src/domain/speech-window.ts`: theo dõi độ dài phần chưa chốt và độ to, báo lúc nên cắt. Quy tắc theo từng tiếng, hiện chỉ có tiếng Nhật.
2. `src/engine/live-recognizer.ts`: bọc `TinyAsrWasmBridge`, nối nhiều phiên thành một mốc giây liên tục, bỏ dấu lửng ở chỗ TinySub tự cắt.
3. Đoạn ngắn làm bộ nhận diện giải mã dày tới mức máy không kịp (133% một nhân). Cho đồng hồ của nó chạy nhanh gấp 3 để nhịp thưa lại, chỉ với tiếng bị cắt đoạn.
4. `TinyAsrWorkerController` dùng `LiveRecognizer` cho phụ đề trực tiếp; nhận diện tệp không đổi.
5. Chọn mức cắt trên 8 video của bộ đo, rồi kiểm tra lại trên 9 video khác chưa dùng tới.
6. Thay các video trong bộ đo có phụ đề mẫu không khớp lời nói.
