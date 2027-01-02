# Spec: m10-word-lookup

> **Decisions**:
> **Contracts**:

## Overview

Người học bấm vào một từ tiếng Anh trong Side Panel để xem nghĩa tiếng Việt trong khung nổi cạnh từ: nghĩa trong câu đó trước, các nghĩa khác sau. Từ lưu lại được kèm câu để ôn. Mọi thứ chạy trên máy và miễn phí.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a Vietnamese viewer learning English, I want to press a word and see what it means in that sentence so that I can keep watching.
- As a learner, I want other meanings nearby so that I can judge for myself when the app guesses wrong.
- As a learner, I want to keep words with their film line so that I remember where I met them.

## Acceptance Criteria

### AC-1: Press a word (Đợt 1)
Given một câu tiếng Anh trong tab Trực tiếp hoặc trong một phiên cũ, và TinySub đang dịch sang tiếng Việt, hoặc đang tắt dịch nhưng giao diện là tiếng Việt
When người dùng bấm vào một từ
Then khung nghĩa nổi lên cạnh từ đó, không đẩy câu nào đi chỗ khác và không tràn khỏi Side Panel, và từ đang tra được làm nổi. Mỗi lúc chỉ một khung nghĩa mở; bấm lại từ đó, bấm ra ngoài, bấm nút đóng, nhấn Esc hoặc cuộn từ đó khuất đi thì đóng. Video không dừng và không tua.

### AC-2: Meaning in this sentence (Đợt 1)
Given khung nghĩa vừa mở
When bộ dịch trên máy trả lời
Then dòng đầu hiện nghĩa của từ trong câu đó, kèm nhắc rằng máy có thể đoán sai. Kết quả không dùng được thì thay bằng bản dịch riêng của từ, không bao giờ hiện cả câu hoặc chữ lạc.

### AC-3: Other meanings (Đợt 1)
Given từ có trong từ điển, kể cả ở dạng chia như "went" hay "stopped"
When khung nghĩa mở
Then hiện từ gốc, loại từ và 3 nghĩa, kèm nút xem thêm khi còn nghĩa khác. Nghĩa khớp với nghĩa trong câu được xếp đầu. Không có trong từ điển thì chỉ hiện nghĩa trong câu, không báo lỗi.

### AC-4: Fast and light (Đợt 1)
Given gói dịch đã có trên máy
When người dùng bấm vào một từ
Then nghĩa từ điển hiện trong 0,3 giây và nghĩa trong câu hiện trong 1 giây ở ít nhất 9 trên 10 lần. Chỉ đọc phần từ điển của chữ cái đầu. Phụ đề đang chạy không chậm đi. Bấm nhanh nhiều từ thì chỉ kết quả của từ cuối được hiện.

### AC-5: Good enough to trust (Đợt 1)
Given 100 từ chưa từng dùng để thiết kế, lấy từ lời nói trong video thật
When chấm bằng tay theo nghĩa trong câu
Then ít nhất 80 từ có nghĩa trong câu đúng. Không đạt thì báo người dùng trước khi làm tiếp.

### AC-6: Replay still works (Đợt 1)
Given một câu tiếng Anh tua được
When người dùng bấm nút mốc giờ có hình phát
Then video nhảy tới câu đó như trước. Nút cao ít nhất 28px. Câu tiếng khác vẫn bấm cả thẻ để nghe lại như cũ.

### AC-7: Keyboard and screen reader (Đợt 1)
Given người dùng dùng bàn phím
When di chuyển tới một câu
Then phím Tab chỉ dừng một lần cho cả dòng chữ, phím mũi tên đi qua từng từ, Enter mở nghĩa. Nghĩa vừa hiện được đọc lên một lần.

### AC-8: Private, free, no new permission (Đợt 1)
Given người dùng tra bất kỳ từ nào
When nghĩa được tìm
Then không có từ hay câu nào rời khỏi máy, manifest không có quyền mới và gói cài không quá 4 MB, chưa tính từ điển tiếng Nhật của m11. Chưa có gói dịch thì vẫn hiện nghĩa từ điển, và chỉ tải gói dịch khi người dùng bấm.

### AC-9: Save a word (Đợt 2)
Given khung nghĩa đang mở
When người dùng bấm Lưu từ
Then từ được lưu kèm nghĩa trong câu, câu gốc, câu dịch, tên video và mốc giờ; bấm lại thì gỡ câu này, hết câu thì gỡ luôn từ. Lưu lại cùng một từ gốc ở câu khác thì gộp vào một mục, giữ tối đa 3 câu gần nhất.

### AC-10: Saved words last (Đợt 2)
Given có từ đã lưu
When người dùng đóng trình duyệt, xóa một phiên hoặc xóa mọi phiên
Then từ đã lưu vẫn còn. Giữ tối đa 1.000 từ; đầy thì báo, không tự xóa từ cũ. Trong cửa sổ ẩn danh, nút Lưu từ bị tắt và ghi rõ lý do.

### AC-11: Review saved words (Đợt 2)
Given tab Phiên trước
When người dùng mở Từ đã lưu
Then thấy các từ mới nhất trước, có ô tìm, nghĩa che hiện được để tự nhớ. Xóa một từ thì hoàn tác được trong 10 giây.

### AC-12: Take the words away (Đợt 2)
Given có ít nhất một từ đã lưu
When người dùng bấm tải về
Then nhận được trang HTML in được, hoặc tệp CSV mở đúng tiếng Việt trong Excel và nhập được vào ứng dụng học thẻ.

### AC-13: Hear a word (Đợt 2)
Given máy có giọng đọc tiếng Anh cài sẵn
When người dùng bấm nút loa trong khung nghĩa hoặc ở Từ đã lưu
Then từ được đọc bằng giọng trên máy, không bao giờ dùng giọng trên mạng và không tự đọc. Máy không có giọng nào thì không hiện nút loa.

### AC-14: Straight into Anki (Đợt 2)
Given có ít nhất một từ đã lưu
When người dùng tải tệp Anki rồi nhập vào Anki với loại thẻ Basic
Then Anki tự tạo bộ thẻ TinySub, mặt trước là từ kèm phát âm, mặt sau là nghĩa và câu ví dụ, không phải sửa mẫu thẻ. Nhập lại lần nữa thì không sinh thẻ trùng.

## Technical Constraints

- Phần tính toán ở `src/domain` không dùng Chrome API; `src/ui` không gọi `src/extension`.
- Không thêm thư viện. Gói từ điển là dữ liệu, không chứa mã.
- Ghi rõ nguồn và giấy phép của từ điển ở nơi người dùng thấy được.
- Lịch sử lưu từ bản cũ vẫn đọc được.

## Out of Scope

- Tiếng Hàn, Trung và các tiếng khác: từ điển gần như không có và dịch hay lạc nghĩa. Tiếng Nhật làm riêng ở m11.
- Cụm từ như "give up": từ điển không có. Nghĩa trong câu có thể vẫn giúp được, nhưng không hứa.
- Tra từ trên khung phụ đề của video, trong khung Luyện nói và ở câu còn đang nói dở.
- Phiên âm, nhắc ôn hằng ngày, đồng bộ giữa các máy.

## Open Questions

- [x] Với câu tiếng Anh, bấm vào chữ là tra từ, còn nghe lại thì bấm nút mốc giờ ▶. Người dùng đã duyệt ngày 2027-01-02.

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
