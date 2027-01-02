# Tasks: m9 shadowing practice

## Phase 1: Setup

Đợt 1:

- [x] Thử dừng, phát và đổi tốc độ video trên trang thường và trong khung nhúng của trang khác; ghi kết quả vào `plan.md`

Đợt 2, sau khi người dùng thử xong đợt 1:

- [x] Thử xin quyền micro từ một tab của TinySub; ghi kết quả vào `plan.md`

## Phase 2: Logic

Đợt 1:

- [x] `src/domain/practice.ts`: khoảng phát, khoảng im, chuyển câu, chuyển đoạn
- [x] `src/domain/cue-builder.ts`: chia câu dài thành đoạn lúc chốt câu, lưu kèm câu
- [x] `src/extension/player-bridge.ts` và tệp vòng lặp riêng: phát, dừng, lặp, trả video về như cũ, nhận ra người xem tự điều khiển
- [x] Trang chạy nền và khung phụ đề: ngưng nhận diện, ẩn phụ đề lúc luyện, chạy lại khi thoát

Đợt 2:

- [x] Thu âm trong lượt của người học, nhận ra lượt im lặng, bỏ bản thu cũ
- [x] Thứ tự một lượt khi có thu âm: nghe, nói, nghe lại câu, nghe giọng mình

## Phase 3: UI / API

Đợt 1:

- [x] Kết nối từ Side Panel tới khung có video
- [x] Nút luyện trên từng câu và khung luyện, chữ tiếng Việt và tiếng Anh
- [x] Cập nhật `README.md` và `docs/HOW-IT-WORKS.md`

Đợt 2:

- [x] Nút bật thu âm, xin quyền micro, nút nghe lại giọng mình, chữ tiếng Việt và tiếng Anh
- [x] Ghi rõ trong `README.md` micro dùng lúc nào và bản thu đi đâu

## Phase 4: Tests

Đợt 1:

- [x] Test cho khoảng phát, chia câu, chuyển câu, thoát và người xem tự điều khiển
- [x] Chạy toàn bộ bước kiểm tra một lần, thử một lượt trên Chrome thật
- [ ] Người dùng thử trên YouTube và web phim

Đợt 2:

- [x] Test cho từ chối quyền, lượt im lặng, bỏ bản thu và tắt micro
- [x] Kiểm tra bản thu không vào bộ nhớ lưu trữ và không có yêu cầu mạng nào
- [x] Người dùng thử thu âm bằng micro thật
- [x] Xem máy nghe được gì: bộ nhận diện riêng, giao diện và test
