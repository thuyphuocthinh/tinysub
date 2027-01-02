# Plan: light and dark theme

1. `tokens.css`: màu tối gắn vào `data-theme` trên thẻ gốc thay vì `prefers-color-scheme`.
2. `public/theme.js`: chạy trước lần vẽ đầu, đặt `data-theme` từ lựa chọn đã lưu hoặc màu của máy.
3. `src/domain/theme.ts` giữ luật chọn màu; `src/ui/lib/theme.ts` lưu lựa chọn, nghe máy đổi màu và nghe trang khác của TinySub đổi màu.
4. `ThemeToggle` đặt cạnh nút đổi ngôn ngữ ở Popup và Side Panel.

## Alternatives

- Lưu trong `chrome.storage.local` cùng các cài đặt khác: phải chờ mới đọc được, nên trang chớp sai màu lúc mở.
- Ba lựa chọn Theo máy, Sáng, Tối: thêm một hàng trong Popup cho việc hiếm khi đổi. Thay vào đó, bấm về đúng màu của máy thì lại đi theo máy.

Khung phụ đề trên video giữ nền tối ở cả hai màu, vì nó nằm trên hình chứ không nằm trong giao diện.
