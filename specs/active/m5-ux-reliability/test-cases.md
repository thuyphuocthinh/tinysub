# Test Cases: m5-ux-reliability

> Đợt 1 (AC-1 đến AC-5), Đợt 2 (AC-6 đến AC-11) và Đợt 3 (AC-12 đến AC-14).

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
| TC-19 | AC-6 | Positive | Đổi ngôn ngữ khi đang chạy | Không mở lại âm thanh, nhận diện bằng ngôn ngữ mới, lịch sử ghi tiếp |
| TC-20 | AC-6 | Boundary | Đổi liên tiếp, hoặc đổi khi âm thanh chưa mở xong | Chỉ lần chọn cuối có hiệu lực |
| TC-21 | AC-6 | Negative | Kết quả của ngôn ngữ cũ tới trễ | Bị bỏ qua cho tới khi worker xác nhận đã dừng |
| TC-22 | AC-7 | Positive | Tắt cả gốc và dịch khi đang chạy (chụp trên Chrome) | Popup và Side Panel có lời nhắc và nút "Hiện lại" |
| TC-23 | AC-8 | Positive | Đang chạy ở tab A, mở Popup ở tab B | Hiện tên tab A, nút tới tab, nút chuyển; chuyển thì khung ở tab A ẩn |
| TC-24 | AC-9 | Positive | Nhanh, AI, và AI phải dùng bộ dịch thường (chụp trên Chrome) | Nút cao 28px, dòng giải thích đúng từng trường hợp |
| TC-25 | AC-10 | Negative | Lỗi trang, thu âm, tải gói, khởi động, xử lý âm thanh | Đúng mã lỗi, không lộ chữ của trình duyệt; Thử lại dùng worker mới |
| TC-26 | AC-11 | Positive | Phím tắt bật, tắt, bấm dồn | Dùng cài đặt đã lưu, có thông báo ngắn, bấm dồn chỉ tính một lần |
| TC-27 | AC-11 | Negative | Phím tắt không bật được | Mở Popup để người dùng thấy lý do |
| TC-28 | AC-3, AC-6 | Boundary | Chờ tiếng nói lâu; gói tải lâu | Background không ngủ; âm thanh mở trước khi tải |
| TC-29 | AC-12 | Positive | Tải gói lần đầu, biết dung lượng | Một thanh tiến độ chạy tới, không lùi giữa các chặng, biến mất khi xong |
| TC-30 | AC-12 | Boundary | Không biết dung lượng, hoặc máy chủ báo sai | Thanh chạy không xác định, dữ liệu vẫn nguyên vẹn |
| TC-31 | AC-12 | Negative | Gói đã có trên máy | Không hiện thanh tiến độ |
| TC-32 | AC-13 | Positive | Side Panel rộng 320px (chụp trên Chrome) | Tối đa 2 hàng dưới tiêu đề; lịch sử luôn có cả gốc và dịch |
| TC-33 | AC-13 | Boundary | Chưa có câu nào, hoặc vừa xoá khi đang lọc | Ẩn tìm kiếm, lọc, xuất tệp; không lọc ngầm |
| TC-34 | AC-14 | Positive | Mọi cặp màu chữ và nền, sáng và tối | Tương phản >= 4,5:1 |
| TC-35 | AC-14 | Positive | Phím mũi tên khi khung đang focus | Khung di chuyển, trình phát không nhận phím; tới mép không cộng dồn |
| TC-36 | AC-14 | Positive | Kéo rồi tải lại trang; đặt lại vị trí | Nhớ vị trí; đặt lại thì quên |
| TC-37 | AC-14 | Negative | Dữ liệu vị trí hỏng hoặc extension vừa tải lại | Dùng vị trí mặc định, không lỗi |
| TC-18 | AC-1 đến AC-14 | Gate | arch, typecheck, lint, test, hygiene, build | 0 lỗi, 0 cảnh báo |
| TC-38 | AC-2 | Positive | Xoá một phiên trước rồi Hoàn tác | Chỉ phiên đó mất, sau đó về đúng chỗ cũ; phiên khác không đổi |
| TC-39 | AC-13 | Positive | Chọn tệp ở "Tệp → SRT", sang tab khác rồi quay lại | Tệp và kết quả còn nguyên, trình phát tạm dừng |
| TC-40 | AC-4 | Positive | Toàn màn hình: thẻ video, khung bọc, iframe, Shadow DOM, API webkit | Phụ đề luôn hiện trên video, thoát ra vẫn hiện |
