# Review: hear quiet videos

## Code Review

- **AC-1, AC-2, AC-3, AC-4, AC-5**: không đổi; test cũ vẫn qua.
- **AC-6**: `QuietSpeechBooster` nằm trong `src/domain`, có test riêng. Mức tăng được giữ nguyên khi chuyển từ đoán ngôn ngữ sang nhận diện.

## Test Review

Tỉ lệ nghe sai khi chưa tăng và khi tăng, đo ngoài trình duyệt bằng đúng bộ nhận diện của app, với cùng thuật toán tăng:

| | Chưa tăng | Tăng |
|---|---|---|
| Giọng rõ, tiếng nhỏ -50 dB (Anh, Nhật, 16 câu) | 10,9% | 9,8% |
| Giọng rõ, tiếng nhỏ -70 dB (Anh, Nhật, 16 câu) | 13,4% | 10,9% |
| Tiếng Nhật giọng rõ, âm lượng gốc (20 câu) | 7,8% | 8,2% |
| Tiếng Nhật có tiếng ồn, âm lượng gốc (20 câu) | 15,2% | 15,3% |

Mẫu tiếng nhỏ còn ít nên mức cải thiện là ước lượng.

## Lessons

- Khi có tiếng ồn, lỗi chủ yếu là nghe nhầm chữ chứ không phải mất lời. Lọc ồn trước khi nhận diện không giúp được.
- Bộ nhận diện chịu được tiếng nhỏ tới khoảng -60 dB; nhỏ hơn nữa thì bỏ mất lời rất nhiều.
- Tăng âm lượng quá nhanh (60 dB mỗi giây) làm tiếng Nhật có tiếng ồn kém đi.

## Known Gaps

- Nghe nhầm do tiếng ồn gần như chưa giảm.
- Tệp → SRT chưa được tăng âm lượng.
