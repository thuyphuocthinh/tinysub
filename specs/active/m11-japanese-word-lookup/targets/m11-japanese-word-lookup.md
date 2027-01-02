# Spec: m11-japanese-word-lookup

> **Decisions**:
> **Contracts**:

## Overview

Người học bấm vào một từ trong câu tiếng Nhật ở Side Panel để xem từ gốc, cách đọc, nghĩa tiếng Việt và nghĩa tiếng Anh. Từ lưu lại được kèm câu để ôn. Mọi thứ chạy trên máy và miễn phí.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a Vietnamese viewer learning Japanese, I want to press a word and see how it is read and what it means so that I can keep watching.
- As a learner, I want to press any part of a conjugated verb and get its dictionary form so that I can recognise it next time.
- As a learner, I want the English meaning next to the Vietnamese one so that I can tell when the machine translated it wrongly.

## Acceptance Criteria

### AC-1: Press a Japanese word (Đợt 1)
Given một câu tiếng Nhật trong tab Trực tiếp hoặc trong một phiên cũ, và TinySub đang dịch sang tiếng Việt, hoặc đang tắt dịch nhưng giao diện là tiếng Việt
When người dùng bấm vào một từ
Then khung nghĩa nổi lên cạnh từ đó giống như với tiếng Anh: không đẩy câu nào, mỗi lúc một khung, video không dừng và không tua. Nghe lại câu thì bấm nút mốc giờ có hình phát.

### AC-2: The whole word, in its dictionary form (Đợt 1)
Given một từ bị chia như 食べられなかった, 飲んじゃった hoặc 美しくない
When người dùng bấm vào bất kỳ phần nào của từ đó
Then cả từ được làm nổi và khung nghĩa hiện từ gốc: 食べる, 飲む, 美しい. Trên bộ câu đã dùng để đo, ít nhất 93% số từ ra đúng từ gốc.

### AC-3: How it is read (Đợt 1)
Given từ có chữ Hán
When khung nghĩa mở
Then cách đọc bằng hiragana hiện ngay cạnh từ gốc. Trên bộ câu đã dùng để đo, ít nhất 95% danh từ có cách đọc đúng. Từ chỉ viết bằng kana thì không lặp lại cách đọc.

### AC-4: Vietnamese and English meanings (Đợt 1)
Given từ có trong từ điển
When khung nghĩa mở
Then nghĩa tiếng Việt đứng trên kèm nhắc rằng máy dịch có thể sai, nghĩa tiếng Anh của từ điển luôn hiện ở dưới. Nghĩa hợp với câu được xếp đầu, còn nghĩa khác thì có nút xem thêm. Từ không có trong từ điển thì hiện bản dịch riêng của từ, không báo lỗi.

### AC-5: Good enough to trust (Đợt 1)
Given 100 từ chưa từng dùng để thiết kế, lấy từ lời nói trong video thật
When chấm bằng tay theo nghĩa trong câu
Then ít nhất 80 từ có nghĩa tiếng Việt đúng và ít nhất 90 từ có nghĩa tiếng Anh đúng. Không đạt thì báo người dùng trước khi làm tiếp.

### AC-6: Fast and light (Đợt 1)
Given gói dịch đã có trên máy
When người dùng bấm vào một từ
Then cách đọc và nghĩa tiếng Anh hiện trong 0,3 giây, nghĩa tiếng Việt trong 1 giây, ở ít nhất 9 trên 10 lần. Từ điển chỉ được đọc khi bấm và chỉ đọc phần cần dùng. Phụ đề đang chạy không chậm đi. Bấm nhanh nhiều từ thì chỉ kết quả của từ cuối được hiện.

### AC-7: Private, free, no new permission (Đợt 1)
Given người dùng tra bất kỳ từ nào
When nghĩa được tìm
Then không có từ hay câu nào rời khỏi máy và manifest không có quyền mới. Gói từ điển tiếng Nhật không quá 12 MB. Chưa có gói dịch thì vẫn hiện cách đọc và nghĩa tiếng Anh, và chỉ tải gói dịch khi người dùng bấm. Nguồn từ điển được ghi ở nơi người dùng thấy.

### AC-8: English stays the same (Đợt 1)
Given một câu tiếng Anh
When người dùng bấm vào một từ
Then mọi thứ vẫn như trước. Câu tiếng khác ngoài Anh và Nhật vẫn bấm cả thẻ để nghe lại.

### AC-9: Save a Japanese word (Đợt 2)
Given khung nghĩa của một từ tiếng Nhật đang mở
When người dùng bấm Lưu từ
Then từ gốc, cách đọc, các nghĩa và câu được lưu chung danh sách với từ tiếng Anh, theo cùng giới hạn. Từ tiếng Anh đã lưu trước đây vẫn còn nguyên.

### AC-10: Hear a Japanese word (Đợt 2)
Given máy có giọng đọc tiếng Nhật cài sẵn
When người dùng bấm nút loa
Then từ gốc được đọc bằng giọng tiếng Nhật trên máy. Máy không có giọng tiếng Nhật thì nút loa trong khung nghĩa chỉ cách cài giọng, không đọc bằng giọng tiếng khác hay giọng trên mạng.

### AC-11: Take the words away (Đợt 2)
Given danh sách có cả từ tiếng Anh và tiếng Nhật
When người dùng tải trang in, CSV hoặc tệp Anki
Then từ tiếng Nhật có thêm cách đọc. Trên thẻ Anki, cách đọc nằm ở mặt sau và giọng đọc là tiếng Nhật. Nhập lại lần nữa thì không sinh thẻ trùng, kể cả với từ tiếng Anh đã nhập từ bản trước.

## Technical Constraints

- Phần tính toán ở `src/domain` không dùng Chrome API; `src/ui` không gọi `src/extension`.
- Không thêm thư viện. Gói từ điển là dữ liệu, không chứa mã.
- Phiên và từ lưu từ bản cũ vẫn đọc được.
- Khung nghĩa không tràn khỏi Side Panel rộng 320px.

## Out of Scope

- Tiếng Hàn, tiếng Trung và các tiếng khác.
- Hiện cách đọc trên mọi chữ Hán của câu, giải thích từng chữ Hán, trọng âm, cấp độ JLPT.
- Giảm lỗi nghe nhầm tiếng Nhật: chữ nghe sai thì tra ra cũng sai.
- Tên riêng ngoài những tên có sẵn trong từ điển.
- Tra từ trên khung phụ đề của video, trong khung Luyện nói và ở câu còn đang nói dở.

## Open Questions

- [x] Gói cài nặng thêm khoảng 11 MB để tra được gần đủ từ: người dùng đã duyệt ngày 2027-01-02. Gói thật là 9,92 MB.

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
