# Review: keep every spoken sentence

## Code Review

- **AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7**: không đổi; test cũ vẫn qua.
- **AC-8**: `SpeechWindow` chọn lúc cắt, `LiveRecognizer` nối các phiên. Mốc giây, im lặng dài và dấu lửng ở chỗ cắt đều có test.
- Lỗi gặp khi viết test: im lặng lâu làm phiên bị mở lại liên tục. Đã sửa, chỉ cắt khi đang có chữ chưa chốt.
- Bản đầu tiên tốn 133% một nhân nên phụ đề trễ dần; đã sửa bằng cách giãn nhịp giải mã.

## Test Review

| Tiếng Nhật | Trước | Sau |
|---|---|---|
| 8 video dùng để chọn mức cắt: sai / mất lời | 25,6% / 18,4% | 12,3% / 4,2% |
| 9 video chưa dùng tới: sai / mất lời | 23,2% / 14,1% | 20,5% / 8,6% |
| Giọng đọc rõ | 6,6% | 7,8% |
| Có nhạc nền | 8,7% | 10,4% |
| Có tiếng ồn | 13,4% | 15,2% |
| Dịch lúc đang phát (10 câu): đổi chữ mỗi câu | 3,3 lần | 1,9 lần |
| Dịch lúc đang phát (10 câu): bản cuối ra sau | 3,2 giây | 2,3 giây |

Các tiếng khác: giọng đọc rõ không đổi, các mục khác chênh trong mức dao động giữa hai lần đo.

## Lessons

- Phần chưa chốt càng ngắn thì bộ nhận diện giải mã càng dày. Phải đo cả sức máy lẫn độ chính xác, và đo trong Chrome khi không chạy song song.
- Cắt ngắn chỉ có lợi cho tiếng Nhật; tiếng Việt kém đi khi thử.
- Phụ đề mẫu có thể chứa câu không ai nói. Nghe riêng từng khúc ngắn trước khi kết luận là mất lời.

## Known Gaps

- Tệp → SRT tiếng Nhật vẫn có thể mất lời, chưa sửa.
- Ở chỗ cắt, vài câu sai một hai chữ cuối hoặc bị thêm dấu chấm.
- Khi im lặng, bộ nhận diện tiếng Nhật hay tự thêm "はい"; lỗi này có từ trước.
