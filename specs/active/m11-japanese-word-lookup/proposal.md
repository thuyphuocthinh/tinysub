# Proposal: m11 japanese word lookup

> **Affects**: m11-japanese-word-lookup

## Why

Người học tiếng Nhật khó tra từ hơn người học tiếng Anh: chữ viết liền, không biết từ bắt đầu ở đâu, gặp chữ Hán thì không biết đọc thế nào để gõ vào từ điển. TinySub đã cho bấm vào từ tiếng Anh (m10) nhưng chưa làm cho tiếng Nhật, vì từ điển đang dùng gần như không có tiếng Nhật.

## What

Bấm vào một từ trong câu tiếng Nhật để xem: từ gốc, cách đọc, nghĩa tiếng Việt và nghĩa tiếng Anh. Lưu được từ kèm câu, nghe phát âm, tải cho Anki, giống như tiếng Anh.

Làm hai đợt:

- **Đợt 1:** bấm vào từ để xem nghĩa.
- **Đợt 2:** lưu từ, phát âm, tải về. Chỉ bắt đầu khi đợt 1 đã dùng thử ổn.

Dùng từ điển Nhật - Anh mở JMdict kèm sẵn trong TinySub và bộ dịch có sẵn của Chrome. Không tốn tiền, không gửi gì ra ngoài, không thêm quyền.

## Evidence

Đo ngày 2027-01-02 bằng bản thử, chưa sửa code của TinySub.

**Tìm đúng từ.** 321 câu văn viết (FLEURS) và 8 đoạn lời video thật, hơn 4.000 từ, so với bộ phân tích tiếng Nhật Sudachi:

| Cách | Có trong từ điển | Đúng từ gốc | Cách đọc danh từ đúng |
|---|---|---|---|
| Cắt cả câu từ đầu | 97,7% | 95,8% | 98,1% |
| Chỉ tra từ mảnh được bấm | 97,2% | 84,0% | 96,6% |
| Lùi thêm 2 mảnh rồi cắt lại | 97,4% | 95,6% | 98,1% |

Từ điển Wiktionary tiếng Việt đang dùng chỉ có 7% từ tiếng Nhật trong 40 câu.

**Nghĩa tiếng Việt.** 68 từ lấy ngẫu nhiên, một người đọc và chấm, nên chỉ là ước lượng:

| Cách | Dùng được |
|---|---|
| Chrome dịch riêng từ đó | khoảng 80% |
| Dịch nghĩa tiếng Anh đầu tiên của từ điển | khoảng 80% |
| Chọn nghĩa tiếng Anh theo câu, rồi dịch từng nghĩa | khoảng 90% |

- Cách cuối được chỉnh trên chính 68 từ này, nên phải chấm lại bằng từ mới.
- Chọn theo câu sửa được các lỗi như 急に ("nhanh chóng" thành "đột nhiên") và 三日 ("ngày thứ 3" thành "ba ngày").
- Vẫn sai ở những từ như 大丈夫 ("an toàn") và 全然. Vì vậy luôn hiện kèm nghĩa tiếng Anh.

**Dung lượng.** Cả từ điển là 219.579 mục, khoảng 10,9 MB khi chia 128 phần để đọc nhanh. Chỉ giữ từ thông dụng thì còn khoảng 0,8 MB nhưng tỉ lệ đúng từ gốc tụt còn 87 tới 90%.

**Đo lại bằng code thật của đợt 1 (2027-01-02).** 4.067 từ so với Sudachi: 98,1% có trong từ điển, 96,0% đúng từ gốc, 97,9% đúng cách đọc danh từ. 100 từ mới lấy từ phụ đề video, một người chấm: 86 từ đúng nghĩa tiếng Việt, 96 từ đúng nghĩa tiếng Anh. Lần chấm đầu chỉ được khoảng 77 trên 99 từ; sau khi sửa cách chọn nghĩa thì chấm lại trên 100 từ ở những câu chưa dùng lần nào. Gói từ điển 9,92 MB.

**Giới hạn không sửa được ở đây.** TinySub nghe tiếng Nhật sai khoảng 8% số chữ khi giọng rõ, 15% khi có tiếng ồn. Chữ nghe sai thì tra ra nghĩa cũng sai. Câu thử phần lớn là văn viết, lời thoại phim có thể thấp hơn.
