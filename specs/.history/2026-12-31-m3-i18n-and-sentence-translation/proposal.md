# Proposal: m3-i18n-and-sentence-translation

> **Affects**: m3-bilingual-and-autolang

## Why

Qua trải nghiệm thực tế M3:
1. Bản dịch từ Chrome Built-in `Translator` hiện hơi cứng vì đang dịch rời từng mảnh `committedChunk` ngắn (3–5 từ) rồi nối chuỗi lại thay vì dịch toàn bộ câu hoàn chỉnh sau khi ghép, và overlay dịch cả phần đuôi 1 từ chưa hoàn chỉnh.
2. Toàn bộ giao diện Popup, Side Panel và Overlay hiện đang cố định tiếng Việt, cần hỗ trợ song ngữ giao diện `VI` / `EN` linh hoạt để dùng thoải mái theo ngữ cảnh làm việc.

## What

- **Dịch nguyên câu hoàn chỉnh (Mức 1):** Khi `session-store.ts` ghép mảnh mới vào câu hiện tại, gửi toàn bộ câu hoàn chỉnh sang `offscreen.ts` (`OFFSCREEN_TRANSLATE_TEXT`) để dịch trọn vẹn một mạch rồi thay thế bản dịch trên cue bằng `setCueTranslation`; đồng thời làm mượt nguồn dịch overlay (`buildOverlayTranslationSource`) chỉ nối phần `liveLine` khi đủ cụm từ ổn định (≥ 2 từ).
- **Đa ngôn ngữ giao diện `VI` / `EN`:** Xây `src/domain/i18n.ts` thuần TypeScript (tự nhận mặc định theo `navigator.language`, lưu `locale` trong `TinySubSettings`), thêm nút chuyển nhanh `VI | EN` bằng `<Button>` chung trên Popup & Side Panel và đồng bộ tức thì sang Popup, Side Panel, Background, và Overlay.
