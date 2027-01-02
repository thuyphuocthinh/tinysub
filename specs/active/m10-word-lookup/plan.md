# Plan: m10 word lookup

## Đợt 1: bấm vào từ để xem nghĩa

1. **Gói từ điển.** `scripts/build-dictionary.mjs` đọc dữ liệu Wiktionary tiếng Việt, chỉ giữ mục tiếng Anh: từ, loại từ, tối đa 8 nghĩa, từ gốc của các dạng chia. Chia theo chữ cái đầu, nén gzip, đặt ở `public/dictionary/`. Khoảng 122 nghìn mục kể cả dạng chia, 2,5 MB, phần lớn nhất khoảng 300 KB. Dữ liệu gốc thiếu nhiều dạng quá khứ ("came", "led", "felt") nên script kèm một danh sách động từ bất quy tắc. Chạy tay khi muốn cập nhật, không chạy trong `pnpm build`. Gói nén được đưa vào repo; quy tắc `zero-binary-bloat` chỉ cấm gói model, vốn nặng hơn nhiều.
2. **Tách từ và tìm từ gốc** là hàm thuần ở `src/domain/word-lookup.ts`: bỏ dấu câu, bỏ "'s", tra dạng chia có sẵn trong từ điển trước, rồi mới thử bỏ đuôi -s, -ed, -ing, -ly.
3. **Nghĩa trong câu.** Đặt từ vào dấu ngoặc kép, dịch cả câu bằng bộ dịch Nhanh, lấy chữ trong ngoặc. Bỏ kết quả khi không có đúng một cặp ngoặc, khi dài hơn 4 tiếng Việt, khi giống hệt từ gốc, hoặc khi ôm thêm chữ bên cạnh so với bản dịch riêng của từ; lúc đó dùng bản dịch riêng. Câu vốn có ngoặc kép thì bỏ ngoặc cũ trước.
4. **Xếp nghĩa.** Nghĩa từ điển nào chứa nghĩa trong câu thì đưa lên đầu. Hiện 3 nghĩa, còn lại sau nút "Xem thêm".
5. **Nơi chạy.** `src/engine/dictionary.ts` đọc đúng phần của chữ cái cần tra và giữ lại trong bộ nhớ. Bộ dịch mở trong Side Panel khi bấm từ đầu tiên, không đụng tới bộ dịch đang chạy phụ đề.
6. **Thao tác trên câu.** Giờ cả thẻ câu là một nút nghe lại. Với câu tiếng Anh, chữ thành các từ bấm được, còn nghe lại chuyển về nút mốc giờ có hình ▶, làm to hơn cho dễ bấm. Câu tiếng khác giữ nguyên như cũ.
7. **Biết câu nói tiếng gì.** Phiên đã lưu sẵn tiếng nhận ra được kể từ câu đầu tiên, nên không phải đổi cách lưu và phiên cũ cũng tra được.
8. **Ghi nguồn** từ điển (Wiktionary, CC BY-SA) ở dưới khung nghĩa và trong `README.md`. Đã xem ngày 2027-01-02: Wiktionary tiếng Việt dùng giấy phép CC BY-SA 4.0, cho phép kèm theo khi ghi nguồn.

## Đợt 2: lưu từ

9. **Kho từ** ở `chrome.storage.local`, tách khỏi lịch sử phiên, nên xóa phiên không mất từ. Mỗi mục giữ từ, nghĩa trong câu, câu gốc, câu dịch, tên video, mốc giờ.
10. **Xem lại** ở phần "Từ đã lưu" trong tab Phiên trước, không thêm tab thứ tư vì Side Panel hẹp 320px không đủ chỗ.
11. **Tải về** dùng lại cách làm của trang ôn: một tệp HTML mở bằng trình duyệt, và một tệp CSV để nhập vào ứng dụng học thẻ.
12. **Phát âm** bằng giọng có sẵn của máy (Web Speech), chỉ chọn giọng báo là chạy trên máy. Không thêm quyền, không thêm tệp âm thanh.
13. **Tệp Anki** là tệp văn bản có dòng chỉ dẫn cho Anki 2.1.54 trở lên: cột, bộ thẻ, và thẻ phát âm nằm ngay trong mặt trước. Thử bằng thư viện Anki 26.11: có dòng `#columns` thì mặt sau bị trống, nên không ghi dòng đó.

## Alternatives

- **Chỉ dịch riêng từ:** đơn giản nhất nhưng sai khoảng 1 trên 5 từ.
- **Chỉ dùng từ điển:** người học phải tự chọn giữa nhiều nghĩa, có nghĩa cổ xếp đầu.
- **Dùng AI của Chrome để giải nghĩa:** phải tải khoảng 4 GB và nhiều máy không chạy được.
- **Tải từ điển khi cần:** gói cài nhẹ hơn nhưng phải có chỗ đặt tệp và phải nối mạng. 2,5 MB đủ nhỏ để kèm sẵn.
- **Giữ bấm chữ để nghe lại, nhấp đúp để tra từ:** không ai tự tìm ra, và lần bấm đầu đã làm video nhảy.
- **Tra từ ngay trên khung phụ đề của video:** chữ đổi liên tục nên khó bấm trúng, và khung đó đang dùng để kéo. Để sau.
