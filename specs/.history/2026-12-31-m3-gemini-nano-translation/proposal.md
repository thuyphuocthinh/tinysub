# Proposal: m3-gemini-nano-translation

> **Affects**: m3-bilingual-and-autolang

## Why

Qua kiểm thử thực tế trên TED Talk:
1. Dịch cả phần chữ xám đoán dở (`liveLine`) dễ dính lỗi đồng âm ASR (`"no"` thay vì `"know"`), dẫn đến câu dịch sai nghĩa (`"không có gì ngạc nhiên"`).
2. Chrome `Translator` (NMT nhỏ) dịch sát từng từ, thiếu tự nhiên. Chrome 138+ desktop tích hợp sẵn **Prompt API (`globalThis.LanguageModel` — Gemini Nano)** chạy cục bộ hoàn toàn, có khả năng dịch thoát ý theo ngữ cảnh và sửa lỗi đồng âm nhẹ của ASR.

## What

- Bỏ dịch phần chữ xám `liveLine` chưa chốt trong `buildOverlayTranslationSource` (chỉ dịch phần chữ trắng đã chốt `committedLine` và câu đã ghép hoàn chỉnh).
- Tạo `src/engine/gemini-nano-translator.ts` bọc chuẩn `globalThis.LanguageModel` (`availability`, `create` với `initialPrompts`, `clone()` mỗi câu để tránh tràn context window, `temperature: 0.2`, timeout an toàn & `destroy()`).
- Nâng cấp `OnDeviceTranslatorService` (`src/engine/translator.service.ts`) ưu tiên dùng **Gemini Nano (`LanguageModel`)** trước, tự động fallback mượt sang **Chrome `Translator` API** khi `LanguageModel` chưa sẵn sàng, timeout hoặc gặp lỗi; hiển thị nhãn tinh gọn `AI` trên chip ngôn ngữ của Side Panel khi Gemini Nano đang hoạt động.
