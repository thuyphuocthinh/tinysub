# Spec: m9-shadowing-practice

> **Decisions**:
> **Contracts**:

## Overview

Người học chọn một câu trong lịch sử rồi luyện nói câu đó: tự thu giọng mình, nghe câu gốc và nghe giọng mình khi nào muốn. Không có gì tự phát. Mọi thứ dùng chính video đang mở và chạy trên máy.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a language learner, I want to open one line and practise saying it at my own pace so that nothing plays over me.
- As a beginner, I want to slow the line down and split long ones so that I can keep up.
- As a learner, I want to hear the original line and my own voice when I choose so that I can notice the difference myself.
- As a viewer, I want the video to return to where I was so that practising does not make me lose my place.

## Acceptance Criteria

### AC-1: Nothing plays by itself
Given tab Trực tiếp có một câu tua được
When người dùng bấm nút Luyện nói của câu đó
Then video dừng, khung luyện mở ra và chờ. Video chỉ phát câu khi người dùng bấm Nghe câu gốc, phát đúng một lần rồi dừng. Side Panel cho biết đang thu, đang phát câu gốc hay đang phát giọng mình.

### AC-2: The first sound is not cut
Given mốc đầu câu lệch tối đa 0,4 giây so với lúc nói
When câu được phát để luyện
Then nghe được trọn từ đầu tiên.

### AC-3: Speed
Given đang luyện một câu
When người dùng chọn 0,75x hoặc 1x
Then câu gốc phát theo tốc độ đó, kể cả khi đang phát dở. Khi thoát, video trở về tốc độ trước lúc luyện.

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
Then TinySub ngưng nhận diện và ẩn phụ đề trên video; lịch sử không thêm, mất hay đổi câu nào vì việc luyện. Thoát ra thì phụ đề tự chạy lại.

### AC-7: Leave cleanly
Given đang luyện
When người dùng bấm thoát hoặc đóng Side Panel
Then video trở về vị trí, tốc độ và trạng thái phát hay dừng như trước lúc luyện.

### AC-8: The viewer is in charge
Given đang luyện
When người dùng tự bấm phát hoặc tua trên video, hoặc trang chuyển sang video khác
Then việc luyện kết thúc và tốc độ được trả lại. Bấm phát thì video chạy tiếp từ chỗ đang xem trước lúc luyện; tua thì video ở nguyên chỗ người dùng chọn. Bấm dừng giữa câu thì chỉ dừng câu, chưa thoát.

### AC-9: When the video cannot be controlled
Given trình phát nằm ở trang chưa được phép, hoặc không cho phát lại
When người dùng bấm luyện
Then Side Panel hiện lời nhắc xin phép sẵn có, hoặc báo không luyện được trên trang này; video không bị kẹt ở trạng thái dừng hay tốc độ chậm.

### AC-10: Private and light
Given người dùng luyện bất kỳ câu nào
When việc luyện diễn ra
Then không lưu âm thanh, không gửi gì ra mạng và manifest không có quyền mới. Người dùng chưa bấm Thu âm thì không hỏi quyền micro và không mở micro.

### AC-11: Hear yourself
Given người dùng đã cho phép micro
When người dùng bấm Thu âm rồi bấm Dừng thu
Then TinySub giữ bản thu và không tự phát gì. Người dùng tự chọn nghe câu gốc hoặc nghe giọng mình, bao nhiêu lần cũng được. Không nghe thấy giọng thì nhắc thu lại. Quên bấm dừng thì tự dừng sau 30 giây.

### AC-12: Ask for the microphone only when needed
Given người dùng chưa từng cho phép micro
When người dùng bấm Thu âm lần đầu
Then TinySub nói rõ micro dùng để làm gì rồi mới hỏi quyền. Cho phép xong thì báo đã sẵn sàng, không tự thu. Từ chối, hoặc máy không có micro, thì hiện lời nhắn dễ hiểu và vẫn nghe lại câu gốc được. Chrome không giữ quyền thì nói rõ cần chọn gì để lần sau không bị hỏi lại.

### AC-13: Recordings disappear
Given có bản thu
When người dùng thu lại, sang câu khác, thoát hoặc đóng Side Panel
Then bản thu cũ bị bỏ. Bản thu chỉ nằm trong bộ nhớ, không vào lịch sử, không vào tệp xuất, và micro tắt ngay khi dừng thu.

### AC-14: See what the app heard
Given có bản thu và biết câu đang luyện nói tiếng gì
When người dùng bấm Xem máy nghe được gì
Then TinySub hiện chữ mà TinyASR nghe ra từ bản thu, kèm lời nhắn rằng máy có thể nghe nhầm. Không tô từ đúng sai, không cho điểm. Thu lại hoặc sang câu khác thì chữ cũ biến mất.

## Technical Constraints

- Phần tính toán ở `src/domain` không dùng Chrome API. `player-bridge.js` vẫn là tệp đóng gói riêng, không có React.
- Đoạn chia của câu là trường không bắt buộc; lịch sử lưu từ bản cũ vẫn đọc được.

## Out of Scope

- Chấm điểm phát âm, tô từ đúng sai, lưu hoặc tải bản thu.
- Luyện thẳng từ tab Phiên trước: phải mở lại video trước.
- Luyện khi không mở video, và phím tắt riêng cho việc luyện.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2027-01-02 · m9-shadowing-practice · Người học ngoại ngữ muốn nghe một câu rồi nói nhại theo nhiều lần. TinySub đã có từng câu kèm mốc giờ và bấm là tua t... · review: review.md · chi tiết: .history/2027-01-02-m9-shadowing-practice
