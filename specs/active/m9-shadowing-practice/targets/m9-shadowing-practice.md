# Spec: m9-shadowing-practice

> **Decisions**:
> **Contracts**:

## Overview

Người học chọn một câu trong lịch sử rồi luyện nói theo: video tự phát câu đó, dừng đủ lâu để nói, rồi lặp lại. Ai muốn thì bật thu âm để nghe lại giọng mình ngay sau câu đó. Mọi thứ dùng chính video đang mở và chạy trên máy.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a language learner, I want a line to repeat with a pause after it so that I can speak along without touching the video.
- As a beginner, I want to slow the line down and split long ones so that I can keep up.
- As a learner, I want to hear my own voice right after the original line so that I can notice the difference myself.
- As a viewer, I want the video to return to where I was so that practising does not make me lose my place.

## Acceptance Criteria

### AC-1: Repeat with room to speak
Given tab Trực tiếp có một câu tua được
When người dùng bấm nút luyện của câu đó
Then video phát câu đó, dừng lại một khoảng ít nhất bằng thời gian phát câu, rồi lặp lại cho tới khi người dùng chuyển câu hoặc thoát. Side Panel cho biết đang là lúc nghe hay lúc nói.

### AC-2: The first sound is not cut
Given mốc đầu câu lệch tối đa 0,4 giây so với lúc nói
When câu được phát để luyện
Then nghe được trọn từ đầu tiên.

### AC-3: Speed
Given đang luyện một câu
When người dùng chọn 0,75x hoặc 1x
Then câu phát theo tốc độ đó từ lượt kế tiếp, khoảng dừng dài ra tương ứng. Khi thoát, video trở về tốc độ trước lúc luyện.

### AC-4: Previous, next and pinned lines
Given đang luyện
When người dùng bấm câu trước hoặc câu sau
Then chuyển sang câu liền kề trong danh sách đang hiện; đang lọc câu đã ghim thì chỉ đi qua các câu đã ghim. Ở đầu hoặc cuối danh sách thì nút tương ứng bị tắt.

### AC-5: Long lines
Given một câu dài hơn 6 giây được lưu từ bản này trở đi
When người dùng luyện câu đó
Then câu được chia thành các đoạn ngắn ở dấu phẩy hoặc chỗ ngừng nếu có, và chọn được luyện từng đoạn hay cả câu. Không chia được thì luyện cả câu.

### AC-6: History stays the same
Given phụ đề đang chạy
When người dùng luyện một câu
Then TinySub ngưng nhận diện và ẩn phụ đề trên video; lịch sử không thêm, mất hay đổi câu nào vì việc lặp. Thoát ra thì phụ đề tự chạy lại.

### AC-7: Leave cleanly
Given đang luyện
When người dùng bấm thoát hoặc đóng Side Panel
Then video trở về vị trí, tốc độ và trạng thái phát hay dừng như trước lúc luyện.

### AC-8: The viewer is in charge
Given đang luyện
When người dùng tự bấm phát, dừng hoặc tua trên video, hoặc trang chuyển sang video khác
Then việc luyện kết thúc, video ở nguyên chỗ người dùng chọn, chỉ tốc độ được trả lại.

### AC-9: When the video cannot be controlled
Given trình phát nằm ở trang chưa được phép, hoặc không cho phát lại
When người dùng bấm luyện
Then Side Panel hiện lời nhắc xin phép sẵn có, hoặc báo không luyện được trên trang này; video không bị kẹt ở trạng thái dừng hay tốc độ chậm.

### AC-10: Private and light
Given người dùng luyện bất kỳ câu nào
When việc luyện diễn ra
Then không lưu âm thanh, không gửi gì ra mạng và manifest không có quyền mới. Người dùng chưa bật thu âm thì không hỏi quyền micro và không mở micro.

### AC-11: Hear yourself
Given người dùng đã bật thu âm và cho phép micro
When tới lượt nói
Then TinySub chỉ thu trong lượt đó, rồi phát lại câu trong video và tiếp theo là giọng người dùng, trước khi sang lượt mới. Lượt im lặng thì bỏ qua phần phát giọng. Có nút nghe lại giọng mình thêm lần nữa.

### AC-12: Ask for the microphone only when needed
Given người dùng chưa từng cho phép micro
When người dùng bật thu âm lần đầu
Then TinySub nói rõ micro dùng để làm gì rồi mới hỏi quyền. Từ chối, hoặc máy không có micro, thì hiện lời nhắn dễ hiểu, thu âm trở về tắt và vòng lặp vẫn chạy bình thường.

### AC-13: Recordings disappear
Given có bản thu của một lượt
When người dùng thu lượt mới, sang câu khác, tắt thu âm, thoát hoặc đóng Side Panel
Then bản thu cũ bị bỏ. Bản thu chỉ nằm trong bộ nhớ, không vào lịch sử, không vào tệp xuất, và micro tắt ngay khi hết lượt nói.

## Technical Constraints

- Phần tính toán ở `src/domain` không dùng Chrome API. `player-bridge.js` vẫn là tệp đóng gói riêng, không có React.
- Đoạn chia của câu là trường không bắt buộc; lịch sử lưu từ bản cũ vẫn đọc được.

## Out of Scope

- Chấm điểm phát âm, so chữ giữa giọng người học và câu gốc, lưu hoặc tải bản thu.
- Luyện thẳng từ tab Phiên trước: phải mở lại video trước.
- Luyện khi không mở video, và phím tắt riêng cho việc luyện.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
