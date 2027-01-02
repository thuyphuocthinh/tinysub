# Plan: m9 shadowing practice

## Đợt 1: lặp câu

1. **Thử trước phần rủi ro nhất.** Cho video dừng, phát và đổi tốc độ từ Side Panel, trên trang thường và trong khung nhúng của trang khác. Kết quả ngày 2027-01-02 trên Chrome thật, giữ nguyên quy định chặn tự phát: cả hai trường hợp đều dừng, phát và chạy 0,75x được, dừng lệch chưa tới 0,005 giây. Chưa thử trên web phim thật.
2. **Vòng lặp chạy ngay cạnh video.** Đặt trong `player-bridge.js`, vì nó đã với tới được mọi khung có video. Phần tính toán (phát từ đâu tới đâu, im bao lâu) là hàm thuần trong `src/domain/practice.ts`.
3. **Side Panel giữ một kết nối tới khung đó** bằng `chrome.tabs.connect`. Đóng Side Panel thì kết nối đứt, video tự được trả lại tốc độ cũ và chỗ cũ. Không cần quyền mới.
4. **Khoảng phát.** Video đang chạy thì dừng 0,35 giây rồi mới nhảy tới câu, để câu đang nghe dở không bị ghi sai mốc. Bắt đầu sớm 0,4 giây, kết thúc trễ 0,3 giây. Câu sau đứng sát thì cuối đoạn có thể nghe lẫn một chút; chấp nhận, vì cắt mất chữ khó chịu hơn.
5. **Khoảng im để nói theo.** Bằng 1,2 lần thời gian phát câu ở tốc độ đang chọn, cộng 0,5 giây.
6. **Câu dài hơn 6 giây.** Lúc câu được chốt thì còn mốc từng từ, nên chia luôn và lưu kèm câu, ưu tiên dấu phẩy rồi tới chỗ ngừng. Trên các đoạn đã ghi, 33 trên 34 câu dài chia được, mỗi đoạn trung bình khoảng 4 giây. Tiếng Nhật không có mốc từng từ nên chia theo dấu câu và độ dài, kém chính xác hơn. Câu lưu từ bản cũ thì luyện cả câu.
7. **Tạm ngưng nhận diện.** Trong lúc luyện, trang chạy nền bỏ qua âm thanh, gửi 3 giây im lặng để chốt câu đang dở rồi mới ngưng hẳn. Bộ nhận diện hay kéo chữ cuối sang đoạn im lặng nên mốc cuối của câu đó bị chặn ở lúc bắt đầu luyện, và phụ đề trên video ẩn đi. Side Panel giữ bản sao của câu nên lịch sử đổi cũng không ảnh hưởng.
8. **Giao diện.** Mỗi câu ở tab Trực tiếp có nút luyện. Bấm vào thì hiện khung luyện ở đầu Side Panel: câu gốc chữ lớn, câu dịch ẩn hiện được, trạng thái "Nghe" hoặc "Đến lượt bạn", tốc độ, câu trước, câu sau, thoát.

## Đợt 2: thu âm và nghe lại

9. **Thử quyền micro trước.** Side Panel có thể không hiện được bảng hỏi quyền của Chrome. Khi đó mở một tab của TinySub để hỏi một lần; cho phép rồi thì Side Panel dùng được luôn. Kết quả ngày 2027-01-02: không dựa vào bảng hỏi trong Side Panel nữa mà luôn hỏi từ tab TinySub, vì ở đó giải thích được trước khi hỏi. Trên Chrome thật với micro giả, từ chối thì trang hiện cách mở lại quyền, cho phép thì tab tự đóng và Side Panel tự bật thu âm. Người dùng thử thật thì gặp lựa chọn “Cho phép lần này”: Chrome thu hồi quyền khi tab đóng nên lần nào cũng phải xin lại. Giờ trang hướng dẫn chọn “Cho phép mỗi khi truy cập trang web”, và chờ tab đóng xong mới kiểm tra quyền.
10. **Chỉ thu trong lượt của người học.** Lúc đó video đang dừng nên tiếng phim không lẫn vào. Micro mở trước lượt nói 0,7 giây vì cần một lúc mới chạy, và tắt hẳn ngay khi hết lượt, để biểu tượng micro của Chrome không sáng suốt buổi luyện.
11. **Nghe lại.** Mỗi lượt: nghe câu, nói theo, nghe lại câu trong video, rồi nghe giọng mình. Lượt im lặng thì bỏ qua phần nghe lại. Có nút nghe lại giọng mình thêm lần nữa.
12. **Chỉ giữ bản thu gần nhất, trong bộ nhớ của Side Panel.** Thu lượt mới, sang câu khác hoặc thoát là bỏ.

## Thay đổi sau khi người dùng thử

Người dùng thử thấy việc tự lặp và tự phát lại rất khó chịu, và khó tìm ra chỗ thu âm. Vì vậy **bỏ hẳn vòng lặp tự động**; các ý 2, 5, 8, 10 và 11 ở trên được thay bằng:

- Mỗi câu có nút **Luyện nói** có chữ. Bấm vào thì video dừng và chờ.
- Ba nút trong khung luyện: **Thu âm / Dừng thu**, **Nghe câu gốc**, **Nghe giọng mình**. Bấm gì chạy nấy, mỗi lần phát đúng một lượt.
- **Xem máy nghe được gì**: bộ TinyASR riêng chạy trong Side Panel, mở khi bấm lần đầu và đóng khi thoát luyện, để không đụng tới phụ đề trực tiếp.
- Micro mở khi bấm Thu âm, và chỉ báo "bạn nói đi" khi đã thật sự thu được.

## Alternatives

- **Lưu bản thu để nghe lại sau:** phải giữ giọng người học trên máy; lợi ích ít hơn rủi ro lộ.
- **Tô từ đúng sai bằng TinyASR:** đã đo ngày 2027-01-02 trên speechocean762 (700 câu, người lớn). Trong các từ bị báo chỉ 41% là đọc sai thật, 34% câu đọc đúng hết vẫn bị báo. Loại; chỉ hiện chữ máy nghe được khi người dùng bấm.
- **Chấm điểm phát âm:** model chỉ cho biết nghe ra chữ gì, không đánh giá được phát âm, nên điểm dễ sai.
- **Lưu âm thanh từng câu để luyện khi không mở video:** nặng máy, và là âm thanh của phim có bản quyền.
- **Vòng lặp chạy trong Side Panel:** mỗi lần dừng phải qua nhiều bước nhắn tin nên dễ lẹm sang câu sau.
- **Để nhận diện chạy tiếp:** tốn máy vô ích và câu đang luyện có thể bị thay.
- **Phím tắt riêng:** người dùng đang có hai phím tắt; chờ góp ý rồi mới thêm.
