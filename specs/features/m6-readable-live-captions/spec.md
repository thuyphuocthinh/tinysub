# Spec: m6-readable-live-captions

> **Decisions**:
> **Contracts**:

## Overview

Phụ đề trực tiếp phải đọc kịp: mỗi lúc một câu, chữ đã hiện ít bị sửa và câu cũ không đứng chung với câu mới. Dành cho người xem video với phụ đề gốc, có hoặc không có bản dịch.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a viewer, I want one short caption at a time so that I can read it before it changes.
- As a learner reviewing the transcript, I want each sentence on its own line so that dialogue is not stuck together.
- As a user whose device has no built-in AI, I want TinySub to simply use Fast so that I am not shown a confusing warning.

## Acceptance Criteria

### AC-1: One sentence at a time
Given lời nói gồm nhiều câu liên tiếp
When câu mới bắt đầu
Then câu vừa xong được giữ tới khi câu mới có ít nhất 3 từ, rồi được thay hẳn (khi hiện cả hai dòng thì theo thêm AC-12); hai câu gốc không bao giờ hiện cùng lúc. Khoảng lặng từ 1,2 giây giữa hai từ cũng được coi là hết câu.

### AC-2: Stable words
Given ASR đoán lại cả câu nhiều lần
When từ ở cuối câu chưa được hai lần đoán liên tiếp xác nhận
Then chỉ từ cuối cùng bị giữ lại (hai từ với tiếng viết liền như Nhật, Trung, Thái) để phụ đề không trễ thêm; dấu chấm tạm ở cuối phần đang đoán không hiện và không được coi là hết câu.

### AC-3: Short captions
Given một câu dài hơn 72 ký tự Latin hoặc 32 ký tự Nhật, Trung, Hàn
When câu đang được nói
Then phụ đề chuyển sang trang mới ở dấu ngắt vế hoặc ranh giới từ và chỉ hiện trang mới nhất; phần gốc và phần dịch cao tối đa 2 dòng mỗi phần.

### AC-4: Transcript by sentence
Given ASR chốt nhiều câu trong một lô
When lịch sử được ghi
Then mỗi câu là một mục riêng với mốc thời gian riêng, và dấu "。." chỉ còn "。".

### AC-5: Quiet AI fallback
Given máy, trình duyệt hoặc ngôn ngữ không dùng được AI
When mở popup và bật dịch
Then Nhanh được chọn, AI không bấm được và có một dòng giải thích ngắn; lựa chọn đã lưu không bị đổi.

### AC-6: Careful language detection
Given chế độ Auto
When mới nghe được dưới 4 giây tiếng nói
Then ngôn ngữ chỉ được chốt khi độ chắc chắn đạt 0,9 trở lên.

### AC-7: Thorough file transcription
Given người dùng tạo phụ đề từ tệp
When nhận diện
Then dùng chế độ tìm kỹ (beam 4); phụ đề trực tiếp vẫn dùng chế độ nhanh để không tăng độ trễ.

### AC-8: No lost Japanese speech
Given người nói tiếng Nhật nói liên tục, gần như không nghỉ
When phần chưa chốt dài từ 4 giây
Then TinySub chốt phần đó ở chỗ nghỉ rõ, chậm nhất ở giây thứ 11, và nghe tiếp ngay mà không lệch mốc thời gian; khi chưa có chữ nào thì không cắt. Máy không phải xử lý nhiều hơn trước. Các tiếng khác không bị cắt thêm.

### AC-9: Readable live translation
Given bản dịch của một câu được làm lại nhiều lần trong lúc câu đang được nói
When bản nháp mới về
Then dòng dịch chỉ nối dài thêm, giấu 2 từ cuối chưa chắc (4 chữ với tiếng viết liền); chữ đã hiện chỉ bị viết lại khi hai bản nháp liên tiếp khớp nhau, khi hết câu hoặc khi người nói ngừng khoảng 2,2 giây.

### AC-10: Time to read the translation
Given một câu dịch đang hiện và câu sau đã dịch xong
When tới lượt câu sau
Then câu đang hiện ở lại từ 0,5 tới 0,8 giây tùy số chữ mới (tối đa 0,6 giây khi còn câu khác chờ); trang sau của cùng một câu thì chờ từ 0,8 tới 1,5 giây (tối đa 1 giây khi còn trang khác chờ). Phần cuối đang giấu được hiện trước khi chuyển câu, và dòng dịch không bao giờ chậm quá 4 trang.

### AC-11: Whole-sentence translation
Given một câu nói dài tới 240 ký tự Latin, 90 ký tự Hàn hoặc 48 ký tự Nhật, Trung
When câu được dịch
Then cả câu được dịch một lần để không mất chủ ngữ; bản dịch dài hơn 130 ký tự (44 với tiếng viết liền) được chia trang ở dấu ngắt vế, hiện lần lượt từng trang và chỉ chiếu lại trang đã hiện khi bản cuối đổi chỗ nối giữa hai trang.

### AC-12: Both lines in step
Given phụ đề hiện cả dòng gốc lẫn dòng dịch
When lời gốc sang câu mới mà dòng dịch còn ở câu cũ
Then dòng gốc hiện câu mới ngay, không bao giờ chờ dòng dịch; dòng dịch còn ở câu cũ quá 0,8 giây thì mờ đi cho tới khi có bản dịch mới.

### AC-13: Text that fits the screen
Given cỡ chữ người dùng đã chọn
When video cao hơn 540px, kể cả toàn màn hình
Then chữ và bề rộng khung to dần theo chiều cao video: gấp 1,6 lần ở 1080px và không quá 1,8 lần; video cao 540px trở xuống giữ đúng cỡ đã chọn; mỗi phần vẫn tối đa 2 dòng và khung không tràn khỏi video.

### AC-14: Translation first
Given phụ đề hiện cả hai dòng
When có bản dịch
Then dòng dịch dùng cỡ chữ đã chọn và nổi hơn dòng gốc; dòng gốc nằm trên, nhỏ và dịu hơn nhưng vẫn đạt tương phản 4,5:1. Khi không có bản dịch thì dòng gốc dùng cỡ đầy đủ.

### AC-15: Readable on any scene
Given kiểu chữ viền không có nền
When cảnh phim rất sáng hoặc rất tối
Then chữ có viền đen liền, dày theo cỡ chữ, nên vẫn tách khỏi cảnh phim.

### AC-16: Position that follows the video
Given người dùng đã kéo khung khỏi phụ đề có sẵn của phim
When chuyển giữa khung nhỏ và toàn màn hình, hoặc tải lại trang
Then khung nằm ở cùng vị trí tương đối trên video; vị trí đã lưu từ bản cũ không bị mất và khung luôn nằm trong video.

## Technical Constraints

- Phần chọn chữ để hiện nằm trong `src/domain`, không phụ thuộc trình duyệt và có test riêng.
- Không thêm quyền mới trong manifest.
- Không bật chế độ nhiều luồng: chế độ này đòi cách ly trang của extension, và khi cách ly thì phiên do background mở (phím tắt) không thu được âm của tab.
- `SubtitleDisplayPayload` chỉ có một dòng có chữ mỗi lúc; `OFFSCREEN_SUBTITLE.committedChunks` là danh sách câu.

## Out of Scope

- Chạy nhiều luồng và gợi ý tên riêng bằng tiêu đề video (gợi ý chỉ có tác dụng với beam 4, làm phụ đề trực tiếp trễ hơn).
- Đo chất lượng bản dịch.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m6-readable-live-captions · Người dùng thử ngày 2026-12-31 góp ý: các câu thoại dính vào nhau, chữ đang hiện bị sửa liên tục, câu cũ và câu mới đ... · review: code, test · chi tiết: .history/2026-12-31-m6-readable-live-captions
- 2027-01-01 · m7-accurate-timing-and-search · Mốc trong lịch sử lấy theo lúc nhận diện xong nên trễ 1,7 tới 5,6 giây so với lúc câu được nói: bấm vào câu thì tua q... · review: code, test · chi tiết: .history/2027-01-01-m7-accurate-timing-and-search
- 2027-01-01 · keep-every-spoken-sentence · Trên video thật, phụ đề tiếng Nhật mất khoảng 18% lời. Bộ nhận diện giải mã lại toàn bộ phần chưa chốt mỗi lần nghe t... · review: code, test · forced: baseline · chi tiết: .history/2027-01-01-keep-every-spoken-sentence
- 2027-01-01 · readable-live-translation · Khi đo bằng video thật, bản dịch hoàn chỉnh của nhiều câu chỉ hiện khoảng 0,1 giây rồi bị câu sau đè lên, và chữ đang... · review: code, test · forced: baseline · chi tiết: .history/2027-01-01-readable-live-translation
- 2027-01-01 · comfortable-bilingual-viewing · Rà ngày 2027-01-01, bằng 24 đoạn lời nói đã ghi lại và ảnh chụp bản build 0.3.4 trên cảnh giả lập: · review: code, test · chi tiết: .history/2027-01-01-comfortable-bilingual-viewing
- 2027-01-02 · original-line-never-waits · Người dùng xem bản 0.3.5 và thấy phụ đề chậm hơn 0.3.3. So mã hai bản thì đường đi của dòng gốc chỉ khác một chỗ: từ ... · review: review.md · chi tiết: .history/2027-01-02-original-line-never-waits
- 2027-01-02 · translation-keeps-up · Người dùng báo dòng dịch không đổi cùng lúc với dòng gốc. Dữ liệu 20 đoạn video thật đã ghi cho thấy bản dịch của câu... · review: review.md · forced: baseline · chi tiết: .history/2027-01-02-translation-keeps-up
