# Proposal: m10 word lookup

> **Affects**: m10-word-lookup

## Why

Người xem phim để học tiếng Anh gặp từ lạ liên tục. TinySub đã hiện câu gốc và câu dịch, nhưng muốn biết riêng một từ thì phải chép sang chỗ khác để tra, mất mạch xem và mất luôn câu chứa từ đó.

## What

Bấm vào một từ tiếng Anh trong tab Trực tiếp hoặc Phiên trước để xem nghĩa tiếng Việt trong khung nổi cạnh từ: nghĩa trong câu đó, rồi vài nghĩa khác từ từ điển. Lưu được từ kèm câu để ôn.

Làm hai đợt:

- **Đợt 1:** bấm vào từ để xem nghĩa.
- **Đợt 2:** lưu từ, xem lại và tải danh sách. Chỉ bắt đầu khi đợt 1 đã dùng thử ổn.

Từ điển kèm sẵn trong TinySub, bộ dịch là bộ có sẵn của Chrome. Không tốn tiền, không gửi gì ra ngoài, không thêm quyền.

## Evidence

Đo ngày 2027-01-02, chưa sửa code.

Nghĩa trong câu, 100 từ tiếng Anh lấy ngẫu nhiên từ câu mẫu FLEURS, một người đọc và chấm:

| Cách | Đúng nghĩa trong câu | Thời gian mỗi từ |
|---|---|---|
| Dịch từ đứng một mình | khoảng 78% | 0,01 giây |
| Dịch cả câu có đánh dấu từ, không lấy được thì dịch riêng từ | khoảng 86% | 0,15 giây |
| Từ điển có chứa nghĩa đúng | khoảng 90% | gần như tức thì |

- Dịch riêng từ sai rõ: "dam" ra "con thú mẹ", "large" ra "khoan hồng", "table" trong "periodic table" ra "cái bàn". Cách đánh dấu đúng cả ba.
- Cách đánh dấu không lấy được chỗ đánh dấu ở 12% số từ, và có lúc ôm thêm chữ bên cạnh ("hands" ra "tay sạch sẽ").
- Từ điển là phần Anh - Việt của Wiktionary tiếng Việt, tải qua kaikki.org. Trên phụ đề của 8 đoạn YouTube đã ghi, tra được 93% trong 419 từ khác nhau. Thiếu vài từ thường gặp như "table", "harbor", "which", và **không có cụm động từ** như "give up", "look after".
- Tiếng Nhật, Hàn, Trung: cùng từ điển này chỉ có 0 tới 6% số từ, và dịch phải đi vòng qua tiếng Anh nên lạc nghĩa ("细胞", tế bào, ra "Pin").
- Câu mẫu FLEURS là văn viết. Lời thoại phim có tiếng lóng và cụm từ nên có thể thấp hơn.
