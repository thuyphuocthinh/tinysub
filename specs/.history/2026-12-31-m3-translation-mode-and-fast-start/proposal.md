# Proposal: m3 translation mode and fast start

> **Affects**: m3-bilingual-and-autolang

## Why

Qua trải nghiệm thực tế sau khi tích hợp Chrome Built-in `LanguageModel` (Gemini Nano):
1. Lần đầu mở phiên phụ đề vẫn có độ trễ 2–6 giây vì `offscreen.ts` đang `Promise.all` chờ cả TinyASR lẫn Gemini Nano warm-up rồi mới chuyển sang `"Đang nghe"`.
2. Gemini Nano dịch tự nhiên hơn nhiều nhưng tốn thêm RAM/VRAM (~1.5–2.5 GB khi chạy) so với Chrome Built-in `Translator` API thuần (~50ms warm-up, rất nhẹ pin). Người dùng cần công tắc chọn chế độ dịch phù hợp bối cảnh (**Nhanh & Nhẹ** vs **Tự nhiên (AI)**).

## What

1. **Khởi động TinyASR không bị chặn bởi Translator/Gemini Nano:** `offscreen.ts` mở audio capture và chuyển sang trạng thái `"Đang nghe"` ngay khi mô hình TinyASR sẵn sàng; quá trình warm-up Translator / Gemini Nano chạy nền song song (bảo vệ bằng `AbortSignal` và `configSeq` để hủy gọn nếu người dùng đổi chế độ hoặc bấm Dừng giữa chừng).
2. **Công tắc chọn chế độ dịch (`TranslationMode: 'fast' | 'ai'`):**
   - `'fast'` (**Nhanh & Nhẹ** / **Fast & Light**): chỉ dùng Chrome Built-in `Translator`, hoàn toàn không khởi tạo hay giữ phiên Gemini Nano (tiết kiệm RAM/pin, sạch cảnh báo).
   - `'ai'` (**Tự nhiên (AI)** / **Natural (AI)** — mặc định): ưu tiên Gemini Nano và tự fallback về Chrome `Translator`.
   - Hiển thị bằng component chung `<SegmentedGroup>` trong Popup ngay khi bật dịch song ngữ (`translateTo !== 'off'`), hỗ trợ đổi trực tiếp giữa phiên và lưu bền trong `chrome.storage.local`.
