# Proposal: m9 shadowing practice

> **Affects**: m9-shadowing-practice

## Why

Người học ngoại ngữ muốn nghe một câu rồi nói nhại theo nhiều lần. TinySub đã có từng câu kèm mốc giờ và bấm là tua tới, nhưng muốn lặp thì phải tự bấm lại, tự dừng video để kịp nói. Mỗi lần nghe lại, TinySub còn nhận diện lại câu đó: tốn máy, và câu đang luyện có thể bị thay bằng bản nghe mới.

## What

Thêm chế độ luyện trong Side Panel: chọn một câu, tự thu giọng mình, nghe câu gốc và nghe giọng mình khi nào muốn. Chỉnh được tốc độ, chuyển câu trước và câu sau, luyện riêng các câu đã ghim. Câu dài được chia thành đoạn ngắn. Khi thoát, video trở về chỗ đang xem.

Làm hai đợt:

- **Đợt 1:** nghe lại từng câu. Không cần micro. Bản đầu tự lặp; người dùng thử thấy khó chịu nên đã đổi sang bấm mới phát.
- **Đợt 2:** người học thu âm rồi nghe lại giọng mình để tự so với câu trong video. Đợt 2 chỉ bắt đầu khi đợt 1 đã chạy ổn trên web phim.

Tiếng của câu là tiếng của chính video đang mở. Giọng người học chỉ nằm tạm trong bộ nhớ. Không lưu âm thanh, không gửi gì ra ngoài.

## Evidence

Số đo lấy ngày 2027-01-02, trên các đoạn đã ghi sẵn:

| Tiếng | Số câu | Độ dài thường gặp | Dài hơn 6 giây | Câu sau cách chưa tới 0,4 giây |
|---|---|---|---|---|
| Anh | 30 | 4,5 giây | 47% | 10% |
| Nhật | 40 | 3,7 giây | 8% | 20% |
| Hàn | 33 | 4,5 giây | 36% | 55% |
| Trung | 28 | 2,7 giây | 18% | 79% |

- Mẫu nhỏ, mỗi tiếng 5 đoạn video YouTube, chưa có phim. Câu thoại phim có thể ngắn hơn.
- Mốc đầu câu lệch trung bình 0,17 giây, lớn nhất 0,32 giây; mốc cuối lệch trung bình 0,35 giây (`bench/results/0.3.2.json`, chỉ 4 câu). Vì vậy phải phát sớm hơn một chút để không mất âm đầu.
