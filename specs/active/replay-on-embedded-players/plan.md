# Plan: replay on embedded players

1. Dựng trang thử có trình phát nhúng cùng trang, khác trang và nhúng hai lớp, rồi kiểm tra trong Chrome thật cách xin quyền và cách chạy trong khung nhúng. Chỉ làm tiếp khi bước này chạy được.
2. `manifest.json`: thêm `optional_host_permissions`. Quyền này không hiện lúc cài.
3. Tách phần nhớ vị trí video và tua thành một tệp nhỏ `player-bridge.js`, chạy riêng trong khung nhúng. Phụ đề vẫn do trang chính vẽ, nên không bị hiện hai lần.
4. `tab-bridge.ts`: hỏi vị trí và tua ở mọi khung, chọn khung có video đang phát lớn nhất.
5. Side Panel: thông báo nhỏ kèm nút "Cho phép", chỉ hiện khi phụ đề đang chạy và trình phát nằm ở trang khác.

## Alternatives

- Xin quyền mọi trang ngay lúc cài: bấm ít hơn nhưng lời cảnh báo đáng ngại, trái với cam kết riêng tư.
- Lưu lại âm thanh để phát lại mà không cần quyền: tốn bộ nhớ và không có hình.
