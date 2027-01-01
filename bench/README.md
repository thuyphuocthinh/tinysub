# Bộ đo chất lượng TinySub

```bash
pnpm bench                          # đo mọi mục trừ bản dịch AI, lưu kết quả của phiên bản hiện tại
pnpm bench latency timing           # chỉ đo vài mục
pnpm bench translation-ai           # đo thêm bản dịch AI, lần đầu tải vài GB
pnpm bench recognition --clips=5    # thử nhanh, không lưu kết quả
```

Cần có Google Chrome. Nếu Chrome nằm ở chỗ lạ, đặt biến môi trường `CHROME_PATH`. Lần đầu phải tải câu mẫu, mô hình và gói dịch nên lâu hơn; mọi thứ nằm trong `.bench-cache/`, xóa lúc nào cũng được.

## Đo những gì

| Mục | Ý nghĩa | Cách đo |
|---|---|---|
| `recognition` | Bao nhiêu phần trăm từ bị nghe sai (Nhật, Hàn, Trung tính theo chữ) | 20 câu mỗi thứ tiếng, qua đúng bộ nhận diện trực tiếp của app |
| `latency` | Nói xong một từ thì bao lâu chữ mới hiện, và chữ đã hiện bị sửa mấy lần | 30 giây tiếng Việt và tiếng Anh, phát đúng tốc độ thật |
| `timing` | Mốc trong lịch sử lệch bao nhiêu so với lúc nói | Tiện ích thật trong Chrome chạy ẩn, có tua và tạm dừng |
| `translation` | Bản dịch chế độ Nhanh giống bản người dịch tới đâu | 100 câu mỗi thứ tiếng sang tiếng Việt, điểm chrF 0–100 |
| `video` | Nghe sai bao nhiêu trên video YouTube thật | 8 đoạn khoảng 40 giây mỗi thứ tiếng, danh sách ở `videos.json`, so với phụ đề do người đăng làm |
| `hard-audio` | Nhạc nền, tiếng ồn, nhiều người nói nối nhau làm sai thêm bao nhiêu | Trộn vào đúng các câu của mục `recognition`: nhạc nhỏ hơn giọng 10 dB, tiếng ồn nhỏ hơn 5 dB, bốn người nói cách nhau 0,2 giây |
| `live-translation` | Dòng dịch người xem thật sự thấy lúc đang phát | 10 câu mỗi thứ tiếng, phát đúng tốc độ thật qua bộ dịch trực tiếp của app |
| `translation-ai` | Bản dịch chế độ AI, trên đúng bộ câu của chế độ Nhanh | Chỉ chạy khi gọi tên. Câu AI không trả lời trong 8 giây thì tính bằng bản dịch Nhanh, giống app |

## Đọc kết quả

- Kết quả lưu ở `results/<phiên bản>.json`. Bảng in ra so với bản gần nhất trước đó.
- **Độ trễ phụ thuộc vào máy.** Mỗi lần đo đều kèm `cpuMs`, thời gian máy làm một phép tính cố định. Khác nhau quá 15% thì bảng ghi "không so được". Nên đóng bớt chương trình nặng trước khi đo.
- Với 20 câu, chênh dưới khoảng 1–2 điểm phần trăm ở mục nghe chưa nói lên điều gì.
- Điểm dịch chỉ so mặt chữ với một bản mẫu: dịch đúng mà khác cách nói vẫn bị trừ. Chỉ dùng để so các phiên bản với nhau. Bộ câu vốn soạn bằng tiếng Anh nên tiếng Anh có lợi thế sẵn.
- Mục `recognition` là giọng đọc rõ, từng câu một. Muốn biết ngoài đời ra sao thì xem `video` và `hard-audio`.
- Phụ đề mẫu của `video` do người đăng làm nên cũng có chỗ sai hoặc nói gọn lại. Con số chỉ để so các phiên bản, không phải tỉ lệ sai tuyệt đối.
- Từng câu nghe được nằm ở `.bench-cache/video.json` và `.bench-cache/live-translation.json`.

Câu mẫu: [FLEURS](https://huggingface.co/datasets/google/fleurs) của Google, giấy phép CC BY 4.0, được ghim phiên bản trong `lib/fleurs.mjs`.

Video: [YODAS](https://huggingface.co/datasets/espnet/yodas), lấy từ video YouTube giấy phép Creative Commons. Nhạc và tiếng ồn: [MUSAN](https://www.openslr.org/17/), giấy phép CC BY 4.0; nhạc của Airglow, album Memory Bank (CC BY). Âm thanh và phụ đề chỉ nằm trong `.bench-cache/`, repo chỉ giữ mã video.
