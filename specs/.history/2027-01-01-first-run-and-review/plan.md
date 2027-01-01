# Plan: first run and review

1. **Dịch sẵn.** Chưa có cài đặt đã lưu thì dịch sang ngôn ngữ giao diện. Ai đã lưu cài đặt thì giữ nguyên, kể cả khi đang tắt dịch.
2. **Gói dịch lần đầu.** Khi bấm Bật ở chế độ tự nhận diện, tải luôn gói Anh và ngôn ngữ dịch, vì các tiếng khác cũng đi qua tiếng Anh. Phụ đề bật ngay, không chờ gói. Đã thử: Popup tự tải thì đóng sớm là Chrome bỏ dở, nên Popup nhờ trang chạy nền tải; tin nhắn gửi lúc bấm được Chrome coi như cú bấm của người dùng.
3. **Vẫn thiếu gói.** Hiện lời nhắc trên video và mở lại Popup một lần. Gói đã yêu cầu lúc bấm Bật thì chờ 20 giây rồi mới nhắc. Trong lúc thiếu, `live-translator.ts` kiểm tra lại đều đặn để tự dịch ngay khi gói tải xong, dù tải từ đâu.
4. **Ghim đúng câu.** Background nhớ câu đang hiện trên video lúc bấm. Câu đó đã lưu thì ghim ngay; chưa lưu thì đánh dấu chờ, khi câu được lưu thì ghim. So câu bằng phần chữ trùng nhau (`text-overlap.ts`, tách từ `bilingual-sync.ts`), và cho câu chờ lớn theo chữ trên video.
5. **Phiên cũ.** Thêm nút lọc câu đã ghim giống tab Trực tiếp, và nút mở lại video dựng từ địa chỉ đã lưu.
6. **Trang ôn.** Hàm thuần ở `src/domain` tạo một tệp HTML, không có script và không tải gì từ mạng. Chữ của người dùng được thoát ký tự.

## Alternatives

- Trang chào mừng sau khi cài: thêm một màn hình phải đọc; bấm một nút là chạy thì không cần.
- Xuất CSV cho Excel: máy cài tiếng Việt thường dồn hết vào một cột.
- Trang gom mọi câu đã ghim của tất cả phim: hữu ích nhưng là tính năng mới, để sau khi có góp ý.
- Chốt câu sớm hơn để `Alt+B` đúng: làm nhận diện kém chính xác đi.
- Hiện phần trăm và thời gian còn lại khi tải: một gói dịch đo được khoảng 20 giây, thanh chạy hiện có là đủ.
