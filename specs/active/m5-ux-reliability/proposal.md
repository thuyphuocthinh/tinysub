# Proposal: m5 ux reliability

> **Affects**: m1-live-tab-subtitles, m2-sidepanel-seek-bookmarks, m3-bilingual-and-autolang

## Why

Rà soát giao diện ngày 2026-12-31 (chụp 9 trạng thái Popup/Side Panel, đo Overlay bằng dữ liệu giả lập, đọc code) cho thấy hình thức đã gọn và nhất quán, nhưng người dùng dễ **mất dữ liệu** và **không biết ứng dụng đang làm gì**:

- Bật lại phụ đề xoá toàn bộ lịch sử và câu đã ghim mà không báo trước.
- Chế độ Auto hiện "Đang tải…" mãi khi video chưa có tiếng nói.
- Câu dài làm mất chữ mới nhất: chữ gốc mới nhất chỉ hiện đủ ở 1/9 tổ hợp cỡ chữ và bề rộng video đã đo.
- Phụ đề cũ vẫn che video sau 30 giây im lặng.

## What

Chia thành 3 đợt, mỗi đợt dùng được độc lập:

1. **Đợt 1 – Không mất dữ liệu, không mất chữ:** AC-1 đến AC-5.
2. **Đợt 2 – Luôn biết ứng dụng đang làm gì:** AC-6 đến AC-11.
3. **Đợt 3 – Gọn và dễ tiếp cận hơn:** AC-12 đến AC-14.

Spec tổng hợp: `targets/m5-ux-reliability.md`. Spec m1, m2, m3 chỉ được sửa ở những dòng mâu thuẫn với thay đổi mới.
