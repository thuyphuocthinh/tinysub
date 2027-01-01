# Plan: readable live translation

1. `src/domain/translation-pacer.ts`: nhận bản dịch của từng câu, quyết định hiện dòng nào và chờ bao lâu. Không đụng trình duyệt, nhận giờ từ bên ngoài để test được.
2. Khi bộ nhận diện gộp hai câu lại, số thứ tự câu bị lùi. Pacer khớp lại theo nội dung để không bỏ mất câu.
3. `src/domain/live-clause-tracker.ts`: báo một lần khi câu vừa xong, không dịch riêng một từ lẻ.
4. `src/extension/live-translator.ts`: đưa bản dịch qua pacer, hẹn giờ cho câu đang chờ, hủy hẹn khi tắt hoặc đổi ngôn ngữ.
5. `bench/tasks/live-translation.mjs`: thêm `vanishedPercent`.
6. Chỉnh trên 12 video và 48 câu đọc rõ, rồi kiểm tra lại trên 20 video chưa dùng tới.
7. Phần cuối đang giấu chỉ hiện sau khoảng 2,2 giây không có chữ mới. Hiện ngay ở 1,2 giây làm chữ bị sửa nhiều hơn, vì bộ nhận diện hay trả chữ theo từng đợt.
8. `src/domain/translation-pages.ts`: chia bản dịch thành trang. Chỗ ngắt chỉ phụ thuộc phần chữ phía trước nên trang đã hiện không nhảy khi câu dài thêm.
9. Nới giới hạn cắt câu gốc: Latin 140 → 240, Hàn 48 → 90. Nhật và Trung giữ 48 vì chấm theo nghĩa chưa thấy tốt hơn khi nới. Bộ dịch nhận cả câu, còn khung phụ đề vẫn tối đa 2 dòng.
