# Plan: hear quiet videos

## Approach

1. `src/domain/quiet-speech-booster.ts`: theo dõi độ to và tính mức tăng cho từng đoạn 40 ms, chỉ dùng phần đã nghe.
2. `tinyasr-worker.controller.ts`: tăng ngay sau khi đổi về 16 kHz, dùng chung cho đoán ngôn ngữ và nhận diện.

## Alternatives

- Lọc ồn Wiener: 14,6% xuống 14,0%, chưa vượt sai số. Không dùng.
- RNNoise: 14,6% lên 14,8% và tốn thêm khoảng 20% một nhân. Không dùng.
- Bộ lọc chống dội tần số tốt hơn khi đổi 48 về 16 kHz: không khác. Không dùng.
- Tìm kỹ hơn (beam 2): có tiếng ồn 14,6% xuống 13,4%, nhưng chữ ra chậm thêm khoảng 0,1 giây, 10% chữ chậm nhất của tiếng Việt thêm 0,65 giây. Chưa bật.
