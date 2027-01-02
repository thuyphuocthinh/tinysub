# Plan: live switch and file studio

1. Nút trong Side Panel gửi đúng lệnh mà Popup đang gửi, cho tab đang mở. Chrome đòi người dùng đã mở TinySub từ thanh công cụ trên tab đó; chưa có thì báo cách làm.
2. Chia dòng: gom thành câu trước, rồi chọn cách chia có các dòng đều nhau nhất và ưu tiên cắt sau dấu phẩy hoặc chỗ nghỉ.
3. Đọc tệp từng đoạn bằng thư viện `mediabunny` (MPL-2.0, chạy trên máy), đổi về 16 kHz theo khối 30 giây. Định dạng nào thư viện chưa đọc được thì dùng cách cũ.
4. Lưu một bản nháp trong `chrome.storage.local`: chỉ chữ và tên tệp, không lưu tệp; cửa sổ ẩn danh thì không lưu.
5. Việc gì ghi đè lên câu đã sửa tay đều hỏi trước.
