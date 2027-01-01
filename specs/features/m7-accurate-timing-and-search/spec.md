# Spec: m7-accurate-timing-and-search

> **Decisions**:
> **Contracts**:

## Overview

Mỗi câu trong lịch sử mang đúng mốc lúc nó được nói, để bấm vào là nghe lại đúng chỗ và tệp phụ đề xuất ra khớp với video. Người dùng tìm lại được một câu trong mọi phiên đã lưu, kể cả khi gõ không dấu.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a learner, I want to click a line and hear exactly that line so that I do not have to rewind by hand.
- As a user exporting subtitles, I want the file to match the video so that I can use it directly.
- As a returning user, I want to search past sessions so that I can find a line without opening each one.

## Acceptance Criteria

### AC-1: Timed by when it was spoken
Given phụ đề trực tiếp đang chạy trên một video
When một câu được chốt, dù nhận diện xong trễ nhiều giây
Then mốc đầu và cuối của câu lệch không quá 0,5 giây so với lúc nói trong video.

### AC-2: Pause, seek and speed
Given người xem tạm dừng, tua hoặc đổi tốc độ sau khi câu được nói
When câu đó được chốt
Then mốc vẫn là vị trí video lúc câu được nói; nếu người xem tua giữa câu thì mốc đầu tính lùi từ lúc câu nói xong.

### AC-3: Partial replay
Given lịch sử có một mục dài
When người xem tua lại và chỉ nghe một phần của mục đó
Then mục dài được giữ nguyên, không bị thay bằng phần ngắn hơn.

### AC-4: Accent-insensitive search
Given lịch sử có câu chứa "lịch sử"
When người dùng gõ "lich su" ở tab "Trực tiếp" hoặc "Phiên trước"
Then câu đó được tìm thấy, trong cả lời gốc lẫn bản dịch.

### AC-5: Search past sessions
Given có phiên đã lưu
When người dùng gõ vào ô tìm của "Phiên trước"
Then chỉ còn các phiên khớp tên video hoặc nội dung, mỗi phiên hiện số câu khớp và một câu ví dụ; mở phiên thì chỉ thấy câu khớp kèm nút "Xem tất cả câu"; nút "Xóa tất cả" ẩn trong lúc tìm.

### AC-6: Clear popup label
Given popup đang mở
When nhìn nút mở Side Panel
Then nút ghi "Lời thoại" (tiếng Anh: "Transcript") và mở tab "Trực tiếp".

## Technical Constraints

- Âm thanh gửi cho worker kèm giờ thu; câu trong `OFFSCREEN_SUBTITLE.committedChunks` mang giờ thật `startAt` và `endAt`.
- `OVERLAY_GET_VIDEO_TIMES` nhận danh sách giờ thật và trả vị trí video tương ứng; vị trí được nhớ tối đa hai phút và chỉ nằm trong trang.
- Không thêm quyền mới trong manifest. Mốc của lịch sử đã lưu từ bản cũ giữ nguyên.

## Out of Scope

- Giảm độ trễ của phụ đề trên video.
- Chọn cách cải thiện chất lượng bản dịch.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2027-01-01 · m7-accurate-timing-and-search · Mốc trong lịch sử lấy theo lúc nhận diện xong nên trễ 1,7 tới 5,6 giây so với lúc câu được nói: bấm vào câu thì tua q... · review: code, test · chi tiết: .history/2027-01-01-m7-accurate-timing-and-search
