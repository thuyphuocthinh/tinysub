# Plan: comfortable bilingual viewing

1. **Hai dòng khớp nhau.** Logic thuần ở `src/domain`: khi lời gốc sang câu mới mà dòng dịch còn ở câu cũ, giữ dòng gốc lại tối đa 0,8 giây. Hết 0,8 giây thì dòng gốc đi tiếp và dòng dịch cũ mờ đi. Dòng dịch không chậm thêm.
2. **Cỡ chữ theo video.** `overlay-geometry.ts` tính hệ số từ chiều cao video: cao tới 540px thì giữ nguyên, cao 1080px thì gấp 1,6 lần, không vượt 1,8 lần. Khung rộng ra cùng hệ số.
3. **Thứ bậc hai dòng.** `overlay-styles.ts`: dòng dịch cỡ đầy đủ, màu trắng; dòng gốc nhỏ hơn và dịu hơn. Thứ tự giữ nguyên: gốc ở trên, dịch ở dưới.
4. **Chữ viền.** Viền đen dày theo cỡ chữ thay cho bóng mờ 1px.
5. **Vị trí.** `overlay-drag.ts` lưu theo tỉ lệ khung video; vị trí cũ tính bằng px được đổi sang một lần.
6. Chạy lại đúng phép mô phỏng và bộ ảnh đã dùng để rà, rồi cho người dùng xem thử trên phim.

## Kết quả thử trước trên dữ liệu đã ghi

| Giữ dòng gốc tối đa | Anh | Nhật | Hàn | Trung | Dòng gốc chậm thêm ở chỗ bị lệch |
|---|---|---|---|---|---|
| Không giữ (hiện tại) | 24% | 22% | 41% | 27% | 0 giây |
| 0,8 giây (chọn) | 13% | 10% | 25% | 18% | 0,6 tới 0,8 giây |
| 1,2 giây | 10% | 6% | 18% | 14% | 0,8 tới 1,1 giây |
| 2 giây | 5% | 2% | 9% | 8% | 1,1 tới 1,7 giây |

## Alternatives

- Giữ lâu hơn 0,8 giây: khớp hơn nhưng dòng gốc chậm thấy rõ, mà người dùng đã từng góp ý phụ đề hơi chậm.
- Chỉ làm mờ dòng dịch cũ, không giữ dòng gốc: không chậm thêm nhưng thời gian lệch vẫn như cũ.
- Dịch sớm hơn khi câu mới có ít từ: câu quá ngắn thì dịch sai và phải viết lại, trái với AC-9.
- Tự né phụ đề có sẵn của phim: phải đọc hình ảnh video, nặng máy và không chắc đúng.
