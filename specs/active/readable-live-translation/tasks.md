# Tasks: readable live translation

## Phase 1: Setup

- [x] Ghi lại sự kiện nhận diện để so nhiều cách hiện trên cùng một đầu vào

## Phase 2: Logic

- [x] `translation-pacer.ts`: giấu đuôi, nối dài, giữ đủ lâu để đọc, khớp lại câu bị gộp
- [x] `live-clause-tracker.ts`: báo khi câu xong, bỏ từ lẻ
- [x] `translation-pages.ts`: chia bản dịch dài thành trang
- [x] `live-clause-tracker.ts`: nới độ dài câu gốc theo từng nhóm tiếng

## Phase 3: UI / API

- [x] `live-translator.ts`: dùng pacer và hẹn giờ
- [x] `docs/HOW-IT-WORKS.md`

## Phase 4: Tests

- [x] Test chia trang, câu Hàn dài và cách bộ đo đọc nhiều trang
- [x] Test cho pacer, tracker, translator và chỉ số mới của bộ đo
