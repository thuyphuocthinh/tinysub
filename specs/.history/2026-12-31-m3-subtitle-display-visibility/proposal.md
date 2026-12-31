# Proposal: m3 subtitle display visibility

> **Affects**: m3-bilingual-and-autolang

## Why

Khi xem video song ngữ hoặc luyện nghe ngoại ngữ, người dùng cần linh hoạt ẩn/hiện từng lớp phụ đề trực tiếp trên video mà không phải tắt phiên nhận diện hay mất lịch sử ghi chép:
- Xem song ngữ đầy đủ (**Cả hai** — gốc + dịch).
- Luyện nghe không nhìn bản dịch (**Chỉ gốc** — ẩn dòng dịch).
- Xem phim/video nhanh, gọn khung hình (**Chỉ dịch** — ẩn câu gốc, phóng dòng dịch thành dòng chính sắc nét).
- Tạm ẩn hẳn khung phụ đề khỏi video (**Ẩn**) trong khi vẫn ghi chép ngầm đầy đủ vào Side Panel.

## What

1. Thêm kiểu `SubtitleDisplayMode = 'both' | 'original' | 'translated' | 'hidden'` (mặc định `'both'`) vào `TinySubSettings`, đồng bộ qua `chrome.storage.local` và thông điệp `OVERLAY_STYLE`.
2. Thêm hàm thuần `resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode`, và `resolveOverlayVisibility` trong `src/domain/translation-policy.ts`.
3. Nâng cấp `content-overlay.ts` (+ tách `overlay-dom.ts` giữ gọn dưới 350 dòng) lưu `lastPayload`/`lastStatus` để chuyển đổi **tức thì** ngay trên câu phụ đề hiện tại; ở chế độ `Chỉ dịch` nâng dòng dịch thành dòng chính (`1em`, màu trắng sáng, `margin-top: 0`).
4. Thêm thanh chọn `<SegmentedGroup>` **Hiển thị phụ đề** trong Popup và Side Panel (tự rút gọn còn `Hiện | Ẩn` khi tắt dịch, đầy đủ `Cả hai | Chỉ gốc | Chỉ dịch | Ẩn` khi bật dịch song ngữ), đồng thời cập nhật hiển thị `CueCard` & `LivePreviewBubble` ở Side Panel.
