# Review: fast translation by default

## Code Review

- Chỉ đổi giá trị mặc định: `DEFAULT_SETTINGS.translationMode` là nơi duy nhất quyết định, phụ đề trực tiếp và Tệp → SRT cùng đọc từ đó.
- Các tiêu chí của m3 (AC-1, AC-2, AC-3, AC-4, AC-5) không đổi; test cũ vẫn qua.

## Test Review

- Test giá trị mặc định và trường hợp đã lưu chế độ AI từ trước.
- `pnpm bench translation-ai`, 100 câu mỗi tiếng, điểm chrF của AI so với Nhanh: Anh 49,9 và 59,7; Nhật 42,9 và 46,5; Hàn 42,3 và 46,9; Trung 43,6 và 49,2.

## Lessons

- AI có sẵn trong Chrome dịch sang tiếng Việt kém và chậm hơn bộ dịch có sẵn. Đo trước khi chọn mặc định, đừng suy từ tên gọi.

## Known Gaps

- Máy từng bật phụ đề đã lưu sẵn chế độ AI nên người dùng phải tự chọn Nhanh một lần.
