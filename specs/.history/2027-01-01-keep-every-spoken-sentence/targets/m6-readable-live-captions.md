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
Then câu vừa xong được giữ tới khi câu mới có ít nhất 3 từ, rồi được thay hẳn; hai câu không bao giờ hiện cùng lúc. Khoảng lặng từ 1,2 giây giữa hai từ cũng được coi là hết câu.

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
