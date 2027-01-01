# Proposal: first run and review

> **Affects**: m2-sidepanel-seek-bookmarks, m3-bilingual-and-autolang

## Why

Rà ngày 2027-01-01 bằng cách chạy bản 0.3.5 trên hồ sơ Chrome trắng như một người mới, và đo trên 20 đoạn video thật đã ghi:

- **Dịch đang tắt sẵn.** Người mới bấm "Bật phụ đề trực tiếp" chỉ thấy chữ gốc, không biết app có dịch.
- **Chọn dịch rồi vẫn không thấy bản dịch.** Để tự nhận diện thì gói dịch chưa được tải. Nút tải nằm trong Popup, mà lúc xem video Popup đã đóng. Trên video không báo gì.
- **`Alt+B` ghim nhầm câu.** Câu chỉ được lưu khi người nói ngừng hẳn, thường 5 tới 20 giây một lần. Trong 75% tới 100% thời gian, câu đang hiện trên video chưa được lưu chữ nào, nên phím ghim trúng câu trước đó.
- **Phiên cũ khó ôn.** Không lọc được câu đã ghim, không có đường mở lại video. Một tập phim có hàng trăm câu, phải cuộn tìm.
- **Tệp xuất khó dùng để học.** Chỉ có `.SRT`, `.VTT`, `.MD`, người dùng thường bấm mở không ra bảng đọc được.

## What

Người mới bấm một nút là có phụ đề song ngữ, thiếu gói dịch thì được chỉ đúng chỗ. `Alt+B` ghim đúng câu đang nhìn. Phiên cũ lọc được câu đã ghim, mở lại được video, và xuất được một trang ôn có câu gốc và câu dịch nằm cạnh nhau.
