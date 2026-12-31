# Review: m6 readable live captions

> **Target Spec:** `specs/active/m6-readable-live-captions/targets/m6-readable-live-captions.md`
> **Feature Type:** business logic + UI (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- Toàn bộ phần chọn chữ để hiện nằm ở `src/domain` (`caption-tokens`, `open-word-stabilizer`, `live-caption`, `caption-pipeline`), không phụ thuộc trình duyệt.
- Phụ đề và bộ dịch dùng chung một nguồn chữ đã lọc nên không lệch nhau.
- Không thêm quyền mới trong manifest.
- `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `speckit-ai hygiene`, `speckit-ai lint`: đạt.

## 5b. Test Review

- `pnpm test`: đạt toàn bộ 116 test.
- Phát lại luồng nhận diện thật: chữ đã hiện bị sửa giảm từ 5 xuống 2 lần (Việt) và từ 21 xuống 9 lần (Anh) trong khoảng 30 giây; không lần nào hiện hai câu cùng lúc.
- Thời gian từ lúc nói xong một từ tới lúc hiện (trung vị): Việt 1,85 giây, Anh 1,09 giây; trước m6 là 1,45 và 0,96 giây.
- Tự nhận diện ngôn ngữ: đúng 433/440 câu, trước đó 429/440.
- Đo khung trên 9 tổ hợp cỡ chữ và bề rộng video: phần gốc và phần dịch tối đa 2 dòng, chữ mới nhất luôn thấy.
- Chạy đúng bản đóng gói 0.3.1 trong Chrome chạy ẩn với giọng đọc tiếng Anh thật, không bật được gói dịch.
- Người dùng xác nhận ngày 2026-12-31 là bản 0.3.1 ổn sau khi được nhờ thử độ trễ, video hai người đối thoại và bật dịch.

### Giới hạn đã biết

- Độ trễ còn lại chủ yếu do bộ nhận diện chạy một luồng.
- Trên video hẹp hoặc cỡ chữ lớn, phần đầu của bản dịch dài bị ẩn.
- Chưa đo chất lượng bản dịch.

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Status | Notes |
|---|---|---|---|
| AC-1 | Mỗi lúc một câu | Pass | |
| AC-2 | Chữ ổn định | Pass | Giữ 1 từ cuối; giữ 4 từ làm tiếng Việt trễ thêm khoảng 1,2 giây. |
| AC-3 | Phụ đề ngắn | Pass | |
| AC-4 | Lịch sử theo câu | Pass | |
| AC-5 | Máy không có AI thì dùng Nhanh | Pass | Thử bằng cách tắt AI của Chrome chạy ẩn. |
| AC-6 | Chốt ngôn ngữ thận trọng | Pass | Chậm thêm khoảng 0,3 giây. |
| AC-7 | Nhận diện tệp kỹ hơn | Pass | Tạo phụ đề từ tệp lâu hơn khoảng 1/3. |

### Tiêu chí của spec khác được chỉnh theo m6

| AC ID | Spec | Status | Notes |
|---|---|---|---|
| AC-4 | m1-live-tab-subtitles | Pass | Cách chọn chữ để hiện chuyển sang m6. |
| AC-4 | m5-ux-reliability | Pass | Độ dài tối đa là một trang phụ đề của m6. |
| AC-9 | m5-ux-reliability | Pass | Không có AI thì Nhanh được chọn và nút AI bị khóa. |

### Lessons Learned

- Bật cách ly trang (COOP và COEP) để chạy nhiều luồng làm offscreen không dùng được stream ID do background lấy, nên phím tắt không thu được âm. Muốn thử lại phải giải quyết việc này trước.
- ASR luôn thêm dấu chấm tạm ở cuối phần đang đoán. Chỉ coi là hết câu khi còn từ phía sau hoặc khi câu đã được chốt.
- Tiếng Nhật được trả về thành một "từ" dài cả câu, nên phải tự tách từ trước khi so sánh hay chia trang.
- Khi giữ chữ lại cho ổn định phải đo cả độ trễ từng từ trên bản một luồng, không chỉ đếm số lần chữ bị sửa.
- Tìm kỹ (beam 4) tăng gấp đôi độ trễ của phụ đề trực tiếp, và gợi ý bằng tiêu đề không có tác dụng với beam 1.
- Gộp âm thanh đang chờ không giúp bộ nhận diện chạy kịp hơn vì nó vẫn đoán đủ số lần.
