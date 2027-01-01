# Review: comfortable bilingual viewing

> **Target Spec:** `specs/active/comfortable-bilingual-viewing/targets/m6-readable-live-captions.md`
> **Feature Type:** UI + business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- So câu và thời gian chờ là logic thuần ở `src/domain/bilingual-sync.ts`; `overlay-pairing.ts` chỉ giữ đồng hồ.
- Cỡ chữ, bề rộng và vị trí tính ở `src/domain/overlay-geometry.ts`. `overlay-box-size.ts` tách ra từ `content-overlay.ts`.
- Lời gốc của dòng dịch được gửi kèm phụ đề, nên không phải dịch thêm lần nào.
- Khung rộng thêm một chút khi chọn cỡ chữ 24 và 28px, vì dòng dịch to hơn trước mà vẫn phải vừa 2 dòng.

## 5b. Test Review

- Test tự động: so câu (kể cả khi ASR sửa từ), giữ tối đa 0,8 giây, không giữ khi không có bản dịch hoặc sau lúc im lặng, hệ số cỡ chữ, video dọc và hẹp, vị trí khi vào toàn màn hình, đổi vị trí của bản cũ.
- Chạy lại mô phỏng trên 20 đoạn video thật đã ghi, bằng code của app:

| Tiếng | Hai dòng lệch nhau trước | Sau | Dòng gốc bị giữ trung bình |
|---|---|---|---|
| Anh | 24% | 14% | 0,40 giây |
| Nhật | 22% | 10% | 0,55 giây |
| Hàn | 41% | 27% | 0,71 giây |
| Trung | 27% | 19% | 0,68 giây |

Phần lớn thời gian lệch còn lại thì dòng dịch cũ đã mờ đi.

- Chụp bản build thật trên cảnh giả lập: dòng dịch ở 1080p toàn màn hình từ 1,6% lên 3% chiều cao video; bản dịch dài nhất không bị cắt ở 640x360 và ở 1080p cỡ lớn nhất.

- Người dùng xem thử trên web phim ngày 2027-01-01 và báo ổn. Lúc thử có gặp lỗi "Extension context invalidated" khi kéo khung cũ sau khi tải lại TinySub; đã sửa để khung cũ tự ẩn.

### Giới hạn đã biết

- Không tự né phụ đề có sẵn của phim; người dùng phải kéo khung một lần.
- Khi bộ nhận diện viết lại gần hết câu, dòng dịch đúng có thể bị mờ nhầm cho tới bản dịch kế tiếp.
- Màn hình lớn hơn 1080p: chữ dừng ở 1,8 lần.

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Status | Notes |
|---|---|---|---|
| AC-1 | Mỗi lúc một câu | Pass | Khi hiện cả hai dòng, câu gốc cũ có thể ở lại thêm tối đa 0,8 giây. |
| AC-2 | Chữ không nhảy | Pass | Không đổi. |
| AC-3 | Phụ đề ngắn | Pass | Bản dịch dài nhất vẫn vừa 2 dòng, đã chụp ở 640px và 1080p. |
| AC-4 | Lịch sử theo câu | Pass | Không đổi. |
| AC-5 | AI không dùng được thì về Nhanh | Pass | Không đổi. |
| AC-6 | Đoán ngôn ngữ cẩn thận | Pass | Không đổi. |
| AC-7 | Nghe kỹ với tệp | Pass | Không đổi. |
| AC-8 | Không mất lời tiếng Nhật | Pass | Không đổi. |
| AC-9 | Bản dịch ít viết lại | Pass | Không đổi. |
| AC-10 | Đủ thời gian đọc | Pass | Dòng dịch không chậm thêm. |
| AC-11 | Dịch trọn câu | Pass | Không đổi. |
| AC-12 | Hai dòng khớp nhau | Pass | Xem số đo ở 5b. |
| AC-13 | Chữ vừa màn hình | Pass |  |
| AC-14 | Dòng dịch nổi hơn | Pass |  |
| AC-15 | Đọc được trên mọi cảnh | Pass | Chụp trên cảnh giả lập; người dùng đã xem trên phim. |
| AC-16 | Vị trí theo video | Pass | Người dùng đã thử và báo ổn. |
