# Plan: m7 accurate timing and search

1. `src/domain/audio-clock`: đổi mốc giây của bộ nhận diện thành giờ thật, chịu được quãng âm thanh bị bỏ qua lúc tải gói ngôn ngữ.
2. Worker đóng dấu `spokenEndAt` lên từng từ đã chốt; `cue-builder` trả giờ thật đầu và cuối của mỗi câu.
3. `src/domain/video-timeline` và `overlay-video-clock`: nhớ vị trí video hai phút gần nhất, trả lời "lúc đó video ở giây nào".
4. `transcript-recorder` ghép hai phần trên; `transcript-history` giữ mục đầy đủ khi chỉ nghe lại một phần.
5. `src/domain/transcript-search` dùng chung cho tab "Trực tiếp" và "Phiên trước".
6. Đo trên extension thật trong Chrome chạy ẩn: phát thường, tạm dừng, tua, đổi tốc độ.
