# Review: m9 shadowing practice

## Acceptance criteria

- **AC-1: Pass.** `practice-player.spec.ts`: video dừng rồi im cho tới khi được yêu cầu, phát một lần, không tự lặp.
- **AC-2: Pass.** `practice.spec.ts`: câu được phát sớm hơn mốc đầu một chút.
- **AC-3: Pass.** Test đổi tốc độ lúc đang phát; thoát thì trả lại tốc độ cũ.
- **AC-4: Pass.** Test chuyển câu theo danh sách đang hiện.
- **AC-5: Pass.** Test chia câu ở dấu phẩy hoặc chỗ ngừng và giữ câu nguyên khi không chia được.
- **AC-6: Pass.** Test ngưng nhận diện lúc luyện và bỏ chữ nghe được trong lúc im.
- **AC-7: Pass.** Thử trên Chrome thật: thoát thì video về vị trí, tốc độ và trạng thái cũ.
- **AC-8: Pass.** Test nhận ra người xem tự tua hoặc tự phát.
- **AC-9: Pass.** Test trang không cho phát lại; lời nhắn hiện đúng trong Side Panel.
- **AC-10: Pass.** Manifest không thêm quyền; micro chỉ mở khi bấm Thu âm.
- **AC-11: Pass.** `voice-take.spec.ts`: không tự phát, báo khi không có giọng, tự dừng khi quên.
- **AC-12: Pass.** Test từ chối micro và máy không có micro; trang xin quyền nói rõ nên chọn gì.
- **AC-13: Pass.** Test bỏ bản thu cũ và tắt micro khi thu lại, sang câu khác hoặc rời đi.
- **AC-14: Pass.** `take-recognizer.spec.ts` và `voice-take.spec.ts`. Trên Chrome thật với tệp giọng đọc làm micro giả: chữ ra đúng trọn câu, khoảng 4 giây cho câu gần 8 giây.

## Người dùng góp ý và đã sửa

- Bỏ kiểu tự phát lại, thay bằng khung bấm gì chạy nấy; nút vào có chữ "Luyện nói".
- Danh sách câu không còn hở dưới khung luyện; nút và chữ không bị ép nhỏ khi Side Panel thấp.
- Người dùng đã dùng thử và báo "ổn hết rồi" ngày 2027-01-02; không ghi lại đã thử trên trang nào.

## Vì sao không chấm điểm

Đo trên 700 câu của người lớn học tiếng Anh trong speechocean762: máy bắt được 74% từ đọc sai, nhưng chỉ 41% số từ bị báo là sai thật, và 34% câu đọc đúng hết vẫn bị báo. Bộ này không có người Việt.

## Giới hạn đã biết

- "Máy nghe được" có lúc nghe nhầm và phải chờ vài giây.
- Phải mở video thì mới luyện được.
