# Plan: fast translation by default

1. `DEFAULT_SETTINGS.translationMode` là nơi duy nhất quyết định mặc định; `resolveTranslationMode` và Tệp → SRT đọc từ đó.
2. Không chuyển cài đặt đã lưu: app lưu cả cụm cài đặt nên không phân biệt được người tự chọn AI với người chưa từng chọn.
