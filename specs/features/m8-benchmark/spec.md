# Spec: m8-benchmark

> **Decisions**:
> **Contracts**:

## Overview

Người phát triển TinySub chạy một lệnh để biết bản mới nghe, hiện chữ, ghi mốc và dịch tốt hơn hay kém hơn bản trước.

## Feature Type

- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a maintainer, I want one command that measures quality so that I notice when a change makes subtitles worse.
- As a contributor, I want the same sentences on every run so that my numbers can be compared with others.

## Acceptance Criteria

### AC-1: One command
Given máy có Google Chrome và đã cài gói phụ thuộc
When chạy `pnpm bench`
Then mọi phép đo, trừ bản dịch AI, chạy lần lượt và in một bảng kết quả; `pnpm bench latency timing` chỉ chạy các mục được nêu tên.

### AC-2: Same sentences, real code
Given bộ câu mẫu đã ghim phiên bản
When đo lại nhiều lần
Then luôn dùng cùng các câu đó và dùng trực tiếp code trong `src`; phép đo mốc thời gian chạy trên bản build thật, có tua và tạm dừng.

### AC-3: Compare versions
Given đã có kết quả của bản trước trong `bench/results`
When đo bản hiện tại với số câu mặc định
Then kết quả được lưu theo số phiên bản, và bảng ghi từng chỉ số tốt hơn hay kém hơn; đo với số câu khác thì không lưu.

### AC-4: Honest latency
Given tốc độ máy khác lần đo trước quá 15%
When so độ trễ
Then bảng ghi "không so được" thay vì kết luận tốt hơn hay kém hơn.

### AC-5: Nothing heavy in the repository
Given bộ đo tải âm thanh, mô hình và gói dịch
When chạy xong
Then mọi thứ tải về nằm trong `.bench-cache/` và không được đưa vào Git; Chrome chạy ẩn dùng hồ sơ riêng, không đụng tới Chrome của người dùng.

### AC-6: AI translation on request
Given bản dịch AI cần Chrome tải thêm vài GB
When chạy `pnpm bench translation-ai`
Then bản dịch AI được đo trên đúng bộ câu của chế độ Nhanh, câu AI không trả lời thì tính bằng bản dịch Nhanh; `pnpm bench` không kèm tên mục thì không đo và không tải AI.

### AC-7: Close to real videos
Given các đoạn video YouTube có giấy phép mở kèm phụ đề do người đăng làm
When chạy `pnpm bench video hard-audio`
Then bảng ghi tỉ lệ nghe sai trên video thật, khi có nhạc nền, khi có tiếng ồn, khi bốn người nói nối nhau, và bao nhiêu lượt nói bị dính chung một dòng.

### AC-8: Translation while playing
Given câu mẫu phát đúng tốc độ thật
When chạy `pnpm bench live-translation`
Then điểm dịch tính trên đúng những dòng đã hiện trên phụ đề, kèm số lần đổi chữ, độ trễ và tỉ lệ dòng trôi quá nhanh để đọc.

## Technical Constraints

- Không thêm gói phụ thuộc mới và không đổi gì trong tiện ích.
- Điểm dịch là chrF so với một bản dịch mẫu, chỉ dùng để so các phiên bản với nhau.

## Out of Scope

- Chạy tự động trên GitHub.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2027-01-01 · m8-benchmark · Các script đo chất lượng nằm ngoài repo, mỗi lần đo một kiểu, nên không ai khác chạy lại được và không so được bản mớ... · review: code, test · chi tiết: .history/2027-01-01-m8-benchmark
