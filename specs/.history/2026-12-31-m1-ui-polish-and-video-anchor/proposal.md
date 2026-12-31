# Proposal: m1-ui-polish-and-video-anchor

> **Affects**: m1-live-tab-subtitles

## Why

Qua kiểm thử thực tế trên YouTube, bản M1 đầu tiên gặp 4 vấn đề UI/UX rõ rệt:
1. Hộp phụ đề đang căn giữa theo toàn bộ `viewport` thay vì căn giữa theo khung `<video>`, dẫn đến lệch sang phải và tràn vào cột video đề xuất.
2. Nút "Dừng phụ đề" bị hiện đồng thời 2 icon (`▷` và `■`) do thiếu `[hidden] { display: none !important; }`.
3. Popup sử dụng `<select>` và `<input type="range">` mặc định của trình duyệt cùng bảng màu mint sáng trông đơn điệu và lệch tông với trang video tối.
4. Cửa sổ cắt chữ 120 ký tự cắt cụt giữa câu cũ (`"viên của..."`), chưa ưu tiên ranh giới câu và chưa cho tùy chỉnh kiểu nền phụ đề (kính mờ / tối đặc / viền chữ).

## What

- Neo hộp phụ đề chính xác vào tâm ngang và bề rộng của thẻ `<video>` đang phát (`getBoundingClientRect` + `ResizeObserver` + `scroll` + `fullscreenchange`), bổ sung 3 kiểu nền (`glass`, `solid`, `outline`) và nút căn giữa lại khi hover.
- Nâng cấp `buildSubtitleDisplay` ưu tiên cắt theo ranh giới câu gần nhất (`.`, `?`, `!`) để tránh cụt chữ đầu câu.
- Thay hoàn toàn `<select>` và `<input type="range">` raw trong Popup bằng **Custom Accessible Language Picker** (có tìm kiếm + phím mũi tên/Enter/Esc + checkmark) và **Segmented Pill Controls** cho cỡ chữ & kiểu nền trên tông Neutral Slate hiện đại (Light/Dark), đồng thời sửa triệt để lỗi hiển thị trùng 2 icon.
