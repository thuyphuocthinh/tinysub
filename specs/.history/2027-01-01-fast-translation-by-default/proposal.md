# Proposal: fast translation by default

> **Affects**: m3-bilingual-and-autolang

## Why

`pnpm bench translation-ai` trên bản 0.3.2 cho thấy chế độ AI dịch sang tiếng Việt kém chế độ Nhanh 4–10 điểm chrF ở cả Anh, Nhật, Hàn, Trung, và chậm hơn khoảng 1 giây mỗi câu.

## What

Chế độ dịch mặc định là Nhanh, ở cả phụ đề trực tiếp và Tệp → SRT. Nút AI vẫn còn, lựa chọn đã lưu được giữ nguyên.
