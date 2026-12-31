# Test Cases: m5-ux-reliability

> Đợt 1 (AC-1 đến AC-5). Đợt 2 và 3 bổ sung khi bắt đầu.

| TC ID | AC | Loại | Tình huống | Kết quả mong đợi |
|---|---|---|---|---|
| TC-01 | AC-1 | Positive | Bật lại phụ đề trên cùng video, kể cả sau khi đóng trình duyệt | Giữ câu cũ và dấu ghim, ghi tiếp vào cùng phiên |
| TC-02 | AC-1 | Positive | Bật ở video khác | Phiên cũ vào "Phiên trước", phiên mới trống |
| TC-03 | AC-1 | Boundary | Cùng video YouTube nhưng khác mốc thời gian hoặc danh sách phát; trang dùng `#/bai-1` | Nhận đúng cùng video hoặc khác video |
| TC-04 | AC-1 | Boundary | Không đọc được địa chỉ trang | Không gộp nhầm hai phiên |
| TC-05 | AC-1 | Boundary | Vượt 10 phiên, phiên cũ nhất có câu ghim | Loại phiên cũ nhất không có ghim |
| TC-06 | AC-1 | Positive | Tua lại đoạn đã ghi | Câu mới thay câu cũ, giữ ghim; xuất tệp theo thứ tự thời gian |
| TC-07 | AC-1 | Negative | Quảng cáo chạy cùng mốc thời gian nhưng khác nội dung | Câu cũ không bị thay |
| TC-08 | AC-1 | Security | Phiên ở cửa sổ ẩn danh | Không bao giờ ghi xuống đĩa, không trộn với phiên thường |
| TC-09 | AC-1 | Negative | Hết chỗ lưu | Phiên đang chạy còn nguyên, bật cờ để Side Panel báo |
| TC-10 | AC-1 | Positive | Xoá tất cả | Xoá cả phiên hiện tại và lịch sử, có bước xác nhận |
| TC-11 | AC-2 | Positive | Xoá rồi hoàn tác khi đã có câu mới | Câu cũ trở lại, câu mới vẫn còn |
| TC-12 | AC-2 | Boundary | Hoàn tác sau khi đã đổi video, hoặc khi đã hết hạn | Trả về đúng phiên cũ; hết hạn thì không làm gì |
| TC-13 | AC-3 | Positive | Auto: tải, chờ, nhận ra ngôn ngữ | Overlay nhận `loading`, `detecting`, `listening`, không lặp lại |
| TC-14 | AC-3 | Boundary | Chờ quá 10 giây (đo trên Chrome) | Hiện thêm gợi ý |
| TC-15 | AC-4 | Boundary | 9 tổ hợp bề rộng và cỡ chữ với phụ đề dài tối đa (đo trên Chrome) | Từ cuối của câu gốc và bản dịch nằm trọn trong khung; khung không rộng hơn video |
| TC-16 | AC-5 | Positive | 5 giây không đổi chữ dù ASR vẫn gửi sự kiện trùng | Ẩn đúng một lần, hiện lại khi có chữ mới |
| TC-17 | AC-5 | Boundary | Video đang tạm dừng | Không ẩn; ẩn sau khi phát tiếp |
| TC-18 | AC-1 đến AC-5 | Gate | arch, typecheck, lint, test, hygiene, build | 0 lỗi, 0 cảnh báo |
