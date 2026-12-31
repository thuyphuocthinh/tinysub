# Lessons: m6-readable-live-captions

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m6-readable-live-captions

- Bật cách ly trang (COOP và COEP) để chạy nhiều luồng làm offscreen không dùng được stream ID do background lấy, nên phím tắt không thu được âm. Muốn thử lại phải giải quyết việc này trước.
- ASR luôn thêm dấu chấm tạm ở cuối phần đang đoán. Chỉ coi là hết câu khi còn từ phía sau hoặc khi câu đã được chốt.
- Tiếng Nhật được trả về thành một "từ" dài cả câu, nên phải tự tách từ trước khi so sánh hay chia trang.
- Khi giữ chữ lại cho ổn định phải đo cả độ trễ từng từ trên bản một luồng, không chỉ đếm số lần chữ bị sửa.
- Tìm kỹ (beam 4) tăng gấp đôi độ trễ của phụ đề trực tiếp, và gợi ý bằng tiêu đề không có tác dụng với beam 1.
- Gộp âm thanh đang chờ không giúp bộ nhận diện chạy kịp hơn vì nó vẫn đoán đủ số lần.
