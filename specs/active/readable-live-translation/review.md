# Review: readable live translation

## Code Review

- **AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7**: không đổi; test cũ vẫn qua.
- **AC-8**: `TranslationPacer` giấu phần cuối bản nháp, chỉ nối dài, viết lại khi hai bản nháp khớp nhau, khi hết câu hoặc khi ngừng nói. Có test cho từng trường hợp và cho tiếng viết liền.
- **AC-9**: câu đang hiện được giữ theo số chữ mới; phần cuối đang giấu hiện trước khi sang câu sau; tối đa 3 câu chờ. Có test.
- Câu đang chờ bị hủy khi tắt dịch hoặc đổi ngôn ngữ, có test.
- Lỗi gặp khi làm: bộ nhận diện gộp hai câu làm số thứ tự lùi, khiến câu gộp bị bỏ. Đã khớp lại theo nội dung, có test.
- Một test cũ của tracker được đổi có chủ ý: câu vừa xong nay được báo thêm một lần dù chỉ đổi dấu câu.

## Test Review

Đo cùng lúc trên một máy bằng `pnpm bench live-translation`, 10 câu mỗi tiếng, cũ → mới:

| | Anh | Nhật | Hàn | Trung |
|---|---|---|---|---|
| Điểm dịch (chrF) | 49,2 → 49,7 | 38,4 → 38,4 | 45,7 → 45,5 | 44 → 44,7 |
| Đổi chữ mỗi câu | 2,2 → 1,2 | 2 → 1,5 | 2,9 → 1,7 | 3 → 1,7 |
| Bản cuối vụt mất | 25% → 15% | 17% → 0% | 21% → 3% | 20% → 0% |
| Bản cuối ra sau khi nói xong | 2,7 → 3,7 s | 3,1 → 2,9 s | 3,9 → 4,7 s | 3 → 3,7 s |

Mô phỏng trên 20 video thật chưa dùng để chỉnh, cũ → mới:

| | Anh | Nhật | Hàn | Trung |
|---|---|---|---|---|
| Đổi chữ mỗi phút | 19 → 10,4 | 14,2 → 12 | 16,8 → 12,1 | 10,7 → 8,6 |
| Bản cuối vụt mất | 36% → 14% | 29% → 9% | 42% → 4% | 49% → 16% |

## Lessons

- Số thứ tự câu của `LiveClauseTracker` có thể lùi khi câu được gộp lại. Đừng coi số nhỏ hơn là bản dịch cũ.
- Hiện nốt phần cuối ngay sau 1,2 giây im lặng làm chữ bị sửa nhiều hơn, vì bộ nhận diện trả chữ theo từng đợt.
- Khi đổi cách hiện dòng dịch, kiểm tra bộ đo còn nối được từng dòng với lời gốc không. Lần đo đầu cho điểm thấp sai vì chuyện này.

## Known Gaps

- Mấy chữ cuối câu ra chậm hơn 0,7–1 giây với tiếng Anh, Hàn, Trung.
- Số dòng trôi quá nhanh ở tiếng Anh, Hàn gần như không đổi, vì người nói nhanh hơn tốc độ đọc.
