# Plan: m11 japanese word lookup

## Đợt 1: bấm vào từ để xem nghĩa

1. **Gói từ điển.** `scripts/build-japanese-dictionary.mjs` đọc tệp `jmdict-eng` của dự án jmdict-simplified và ghi ra `public/dictionary/ja-en/`. Giữ: cách viết, cách đọc, loại từ, dấu thông dụng hoặc hiếm của từng cách viết, tối đa 4 nghĩa và 3 cách nói mỗi nghĩa. Mỗi mục chỉ nằm ở một phần; cách viết khác trỏ tới phần đó. Chia 128 phần theo chữ đầu. Chạy bằng `pnpm dictionary:ja`, không chạy trong `pnpm build`. Gói không đưa lên git. Giấy phép của JMdict yêu cầu có cách cập nhật dữ liệu đều đặn, nên phải chạy lại lệnh này trước mỗi lần đóng gói; `pnpm build` báo lỗi khi thiếu gói và nhắc khi gói cũ hơn 45 ngày.
2. **Tách câu thành mảnh bấm được** bằng bộ tách từ có sẵn của Chrome (`Intl.Segmenter`). Không cần đọc từ điển khi chỉ mới hiện câu.
3. **Tìm từ khi bấm.** Lùi 2 mảnh, và lùi tiếp qua phần đuôi hiragana (tối đa 8 mảnh), rồi từ đó lấy đoạn dài nhất có trong từ điển cho tới chỗ được bấm. Nhờ vậy bấm vào bất kỳ mảnh nào của 食べられなかった cũng ra 食べる và cả từ được làm nổi.
4. **Đưa về từ gốc** là hàm thuần ở `src/domain/japanese-forms.ts`: bảng đuôi chia, áp dụng nhiều lượt, chỉ nhận khi loại từ trong từ điển khớp với kiểu chia.
5. **Chọn mục khi trùng chữ.** Ưu tiên cách viết thông dụng, bỏ cách viết hiếm xuống dưới (彼 là かれ, không phải あれ). Đứng sau số thì ưu tiên từ đếm (3人 là にん hoặc り, không phải ひと). Đoạn mở đầu bằng trợ từ như はいい không được thắng いい.
6. **Nghĩa tiếng Việt.** Đánh dấu từ trong câu, dịch câu sang tiếng Anh, chọn nghĩa của từ điển có chữ trùng với bản dịch đó, không trùng thì lấy nghĩa đầu. Khi chữ được đánh dấu trong bản dịch khớp với từ điển thì dịch đúng chữ đó sang tiếng Việt. Dịch riêng từng cách nói sang tiếng Việt, bỏ phần trong ngoặc và chữ "để" ở đầu. Dùng hai bộ dịch Nhật - Anh và Anh - Việt vốn đã có khi xem phụ đề Nhật - Việt.
7. **Khung nghĩa** dùng lại khung của m10. Thứ tự: từ gốc và cách đọc, nghĩa tiếng Việt kèm lời nhắc máy dịch, nghĩa tiếng Anh. Nghĩa từ điển hiện ngay, không chờ bộ dịch.
8. **Tách phần riêng của mỗi tiếng.** `canLookUpWords` trả về tiếng tra được thay cho đúng hoặc sai; `src/engine/dictionary.ts` giữ phần Anh - Việt, phần tiếng Nhật ở `src/engine/japanese-dictionary.ts`. Không đổi kết quả của tiếng Anh.
9. **Ghi nguồn** JMdict (EDRDG) ở dưới khung nghĩa, trong `README.md` và trong các tệp tải về.

## Đợt 2: lưu từ, phát âm, tải về

10. **Kho từ** thêm hai trường: tiếng và cách đọc. Từ đã lưu trước đây không có trường tiếng thì coi là tiếng Anh. Hai từ chỉ gộp khi cùng tiếng, cùng từ gốc và cùng cách đọc.
11. **Phát âm** chọn giọng tiếng Nhật chạy trên máy và đưa kana cho giọng đọc, để nó không đoán sai chữ Hán có nhiều cách đọc. Máy chưa có giọng thì nút loa chỉ cách cài.
12. **Tải về.** CSV và trang in có thêm cột cách đọc. Thẻ Anki: mặt trước là từ kèm giọng đọc tiếng Nhật, mặt sau có cách đọc ở dòng đầu.

## Alternatives

- **Chỉ giữ từ thông dụng (0,8 MB):** nhẹ hơn nhiều nhưng cứ 10 từ thì hơn 1 từ tra không ra hoặc ra sai từ gốc. Để dành nếu sau này cần gói nhẹ.
- **Kèm bộ phân tích tiếng Nhật đầy đủ:** chính xác hơn chút ít nhưng nặng thêm hàng chục MB.
- **Tải từ điển khi cần:** gói cài nhẹ hơn nhưng phải có chỗ đặt tệp và phải nối mạng. Để dành nếu thêm nhiều tiếng nữa.
- **Chỉ hiện nghĩa tiếng Việt:** gọn hơn nhưng khi máy dịch sai thì người học không có gì để đối chiếu.
- **Hiện cách đọc trên mọi chữ Hán của câu:** hữu ích nhưng làm câu dày lên và phải tra cả câu liên tục. Để sau.
