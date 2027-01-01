# Review: m7 accurate timing and search

## Code Review

- **AC-1, AC-2**: `audio-clock` đổi mốc của bộ nhận diện thành giờ thật, `video-timeline` trả vị trí video tại giờ đó. Có test cho tạm dừng, tua và đổi tốc độ.
- **AC-3**: `transcript-history` giữ mục đầy đủ khi chỉ nghe lại một phần. Có test.
- **AC-4, AC-5**: `transcript-search` dùng chung cho hai tab. Có test cho gõ không dấu và cho tìm trong phiên đã lưu.
- **AC-6**: nút ghi "Lời thoại" và mở tab "Trực tiếp".
- Các tiêu chí của m2, m5 và m6 (AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10, AC-11, AC-12, AC-13, AC-14) vẫn giữ; test cũ vẫn qua.

## Test Review

- `pnpm bench timing` trên bản build thật, có tua và tạm dừng: mốc đầu lệch trung bình 0,17 giây, nhiều nhất 0,32 giây; mốc cuối lệch trung bình 0,35 giây.
- Người dùng xác nhận bấm câu trong lịch sử và tìm không dấu trên video thật ngày 2027-01-01.

## Lessons

- Mốc của câu phải tính từ lúc thu âm thanh, không phải lúc nhận diện xong. Độ trễ nhận diện thay đổi nên trừ đi một số cố định không đúng.

## Known Gaps

- Mốc của các phiên lưu từ bản cũ vẫn bị trễ.
