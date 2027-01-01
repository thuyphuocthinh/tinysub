# Review: readable live translation

## Code Review

- **AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7**: không đổi; test cũ vẫn qua.
- **AC-8**: làm ở spec `keep-every-spoken-sentence`; test cũ vẫn qua.
- **AC-9**: `TranslationPacer` giấu phần cuối bản nháp, chỉ nối dài, viết lại khi hai bản nháp khớp nhau, khi hết câu hoặc khi ngừng nói. Có test cho từng trường hợp và cho tiếng viết liền.
- **AC-10**: câu đang hiện được giữ theo số chữ mới; phần cuối đang giấu hiện trước khi sang câu sau; tối đa 4 trang chờ. Có test.
- **AC-11**: câu gốc không còn bị cắt ở 140 ký tự Latin hay 48 ký tự Hàn; `splitPages` chia bản dịch dài thành trang, pacer hiện lần lượt từng trang. Có test cho chỗ ngắt, câu Hàn dài và hai trường hợp bản cuối đổi chỗ nối trang.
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

### Dịch trọn câu (AC-11)

Chấm mù theo nghĩa trên 301 đoạn: 256 đoạn giống hệt, 45 đoạn khác nhau. Người chấm là một AI không biết bản nào cũ, bản nào mới. Cũ → mới, trên 45 đoạn khác nhau:

| | Anh (11) | Hàn (33) | Cả 45 đoạn |
|---|---|---|---|
| Điểm nghĩa (0–4) | 2,55 → 3,36 | 2,21 → 2,82 | 2,29 → 2,93 (+0,64 ± 0,24) |
| Dễ theo dõi (1–3) | 1,73 → 2,55 | 1,58 → 2,24 | 1,62 → 2,29 |
| Đoạn sai nghĩa rõ | 5 → 2 | 24 → 10 | 30 → 13 |
| Mới hơn / hòa / kém | 9 / 1 / 1 | 27 / 1 / 5 | 36 / 2 / 7 |

`pnpm bench live-translation` chạy liền nhau trên cùng một máy, cũ → mới:

| | Anh | Nhật | Hàn | Trung |
|---|---|---|---|---|
| Điểm dịch (chrF) | 51,5 → 51,1 | 39,8 → 38,3 | 43,7 → 44,7 | 44 → 44 |
| Đổi chữ mỗi câu | 0,8 → 1 | 1,4 → 1,2 | 1,5 → 1,1 | 1,2 → 1,3 |
| Bản cuối ra sau khi nói xong | 1,2 → 1,4 s | 1,6 → 1,6 s | 2,6 → 2,6 s | 2,5 → 2,7 s |
| Dòng trôi quá nhanh | 41% → 38% | 6% → 6% | 36% → 45% | 20% → 13% |
| Bản cuối vụt mất | 0% → 0% | 0% → 0% | 4% → 5% | 0% → 13% |

## Lessons

- chrF gần như không thấy được lợi ích của việc dịch trọn câu. Phải chấm theo nghĩa.
- Độ trễ đo ở hai thời điểm khác nhau không so được với nhau, vì tốc độ máy thay đổi. Luôn đo bản cũ và mới liền nhau.
- Khi bản cuối viết lại trang đã đọc, phải so phần **cuối** của trang đó. Chỉ kiểm tra có chứa mấy từ ấy thì vẫn nối sai.
- Nới độ dài câu gốc của tiếng Nhật và Trung không cho nghĩa tốt hơn, nên giữ 48.

- Số thứ tự câu của `LiveClauseTracker` có thể lùi khi câu được gộp lại. Đừng coi số nhỏ hơn là bản dịch cũ.
- Hiện nốt phần cuối ngay sau 1,2 giây im lặng làm chữ bị sửa nhiều hơn, vì bộ nhận diện trả chữ theo từng đợt.
- Khi đổi cách hiện dòng dịch, kiểm tra bộ đo còn nối được từng dòng với lời gốc không. Lần đo đầu cho điểm thấp sai vì chuyện này.

## Known Gaps

- Người nói tiếng Hàn nhanh: câu dài hơn nên nhiều dòng hơn một chút không kịp đọc hết.
- Tiếng Trung: vài bản cuối vụt mất khi câu dịch phải chia trang.
- Bộ nhận diện vẫn đôi khi đặt dấu chấm giữa câu. Phần này chưa sửa.
- Mấy chữ cuối câu ra chậm hơn 0,7–1 giây với tiếng Anh, Hàn, Trung.
- Số dòng trôi quá nhanh ở tiếng Anh, Hàn gần như không đổi, vì người nói nhanh hơn tốc độ đọc.
