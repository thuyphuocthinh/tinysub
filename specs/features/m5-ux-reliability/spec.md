# Spec: m5-ux-reliability

> **Decisions**:
> **Contracts**:

## Overview

Milestone 5 sửa các điểm khó dùng tìm thấy khi rà soát Popup, Side Panel và Overlay của **TinySub**. Mục tiêu là người xem không mất lịch sử, không mất chữ trên video và luôn biết ứng dụng đang làm gì. Không thêm quyền mới và không gửi dữ liệu ra ngoài máy.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a learner, I want my transcript and saved lines to survive restarting subtitles so that I never lose notes.
- As a viewer, I want the newest words to be always visible and old lines to disappear in silence so that subtitles help instead of blocking the video.
- As a new user, I want the app to tell me what it is waiting for and what to do next so that I do not think it is frozen.
- As a keyboard or screen-reader user, I want to control subtitles without a mouse and without constant announcements.

## Acceptance Criteria

### AC-1: Giữ lịch sử khi bật lại phụ đề (Đợt 1)
Given một phiên đã có câu hoặc câu đã ghim
When người dùng bấm "Bật phụ đề" lần nữa
Then:
- Cùng video, kể cả mở ở tab khác (so theo địa chỉ, bỏ tham số thời gian như `t`; YouTube so theo mã video): giữ nguyên các câu cũ và ghi tiếp.
- Video khác: phiên cũ được cất vào "Phiên trước", phiên mới bắt đầu trống; không câu nào bị xoá.
- Khi xem lại đoạn đã ghi, câu mới thay câu cũ khi trùng trên 50% thời gian và ít nhất một nửa số từ, và giữ trạng thái ghim, nên không sinh câu trùng; quảng cáo chạy cùng mốc thời gian không làm mất câu cũ.
- Side Panel mở lại và xuất tệp được từ 10 phiên gần nhất; phiên cũ nhất bị loại khi vượt 10, trừ phiên có câu đã ghim.
- Lịch sử còn nguyên sau khi đóng và mở lại trình duyệt; nút "Xoá tất cả" xoá mọi phiên sau một bước xác nhận.

### AC-2: Xoá lịch sử có thể hoàn tác (Đợt 1)
Given Side Panel đang có ít nhất một câu
When người dùng bấm nút thùng rác
Then danh sách trống ngay, hiện thông báo "Đã xoá N câu" kèm nút "Hoàn tác" trong 10 giây; bấm "Hoàn tác" khôi phục đủ câu, bản dịch, trạng thái ghim và giữ cả câu mới phát sinh trong lúc chờ.
Và mỗi phiên trong "Phiên trước" có nút thùng rác riêng, cũng hoàn tác được trong 10 giây; "Xoá tất cả" nằm ở góc phải phía trên danh sách và chỉ hiện khi có phiên.

### AC-3: Trạng thái chờ tiếng nói ở chế độ Auto (Đợt 1)
Given ngôn ngữ video là Auto và mô hình nhận diện đã tải xong
When ứng dụng chưa nhận ra ngôn ngữ
Then Popup, Side Panel và Overlay hiện "Đang chờ tiếng nói…" thay cho "Đang tải…"; sau 10 giây chưa nhận ra thì hiện thêm "Hãy phát video hoặc chọn ngôn ngữ".

### AC-4: Chữ mới nhất luôn nhìn thấy (Đợt 1)
Given video rộng 420, 640 hoặc 1100px và cỡ chữ 16, 20 hoặc 28px
When phụ đề dài tối đa (một trang phụ đề như `m6-readable-live-captions` quy định)
Then từ cuối cùng của câu gốc và của bản dịch nằm trọn trong khung ở cả 9 tổ hợp; khi thiếu chỗ thì dòng cũ nhất bị ẩn; khung được rộng tới 760px nội dung nếu video đủ rộng.

### AC-5: Tự ẩn khi im lặng (Đợt 1)
Given Overlay đang hiện một câu
When 5 giây trôi qua mà nội dung không đổi và video vẫn đang phát
Then khung mờ dần rồi ẩn, và hiện lại ngay khi có chữ mới; khi video đang tạm dừng thì giữ nguyên câu để người dùng đọc.

### AC-6: Đổi ngôn ngữ video khi đang chạy (Đợt 2)
Given phụ đề đang chạy, kể cả khi Auto nhận sai
When người dùng chọn ngôn ngữ khác trong Popup
Then nhận diện khởi động lại với ngôn ngữ đó mà không cần bấm Dừng, không xin lại âm thanh và không mất lịch sử; ô chọn không còn bị khoá.

### AC-7: Nhắc khi phụ đề đang ẩn (Đợt 2)
Given phụ đề đang chạy
When cả "Phụ đề gốc" và "Bản dịch" đều tắt
Then Popup và Side Panel hiện "Phụ đề đang ẩn trên video, lịch sử vẫn được ghi" kèm nút "Hiện lại".

### AC-8: Báo khi đang chạy ở tab khác (Đợt 2)
Given phụ đề đang chạy ở tab A
When người dùng mở Popup ở tab B
Then Popup hiện "Đang chạy ở:" kèm tên của tab A, với nút "Tới tab đó", và nút chính đổi thành "Chuyển phụ đề sang tab này"; khi chuyển, lịch sử tab A được giữ theo AC-1.

### AC-9: Nhanh và AI dễ hiểu, dễ bấm (Đợt 2)
Given người dùng đã chọn ngôn ngữ dịch
When xem mục chọn chế độ dịch
Then mỗi lựa chọn cao ít nhất 28px và có một dòng giải thích cho lựa chọn hiện tại ("Nhanh: hiện gần như ngay" / "AI: câu tự nhiên hơn, chậm hơn"); nếu chọn AI nhưng máy phải dùng bộ dịch thường thì ghi "AI chưa sẵn sàng, tạm dùng Nhanh"; nếu máy, trình duyệt hoặc ngôn ngữ không có AI thì Nhanh được chọn, AI không bấm được và có dòng giải thích.

### AC-10: Lỗi đúng ngôn ngữ và có cách xử lý (Đợt 2)
Given giao diện là tiếng Việt hoặc tiếng Anh
When có lỗi thu âm, tải gói, khởi động nhận diện hoặc trang không hỗ trợ
Then thông báo hiện đúng ngôn ngữ giao diện và có bước tiếp theo (ví dụ "Kiểm tra mạng rồi bấm Thử lại"); chi tiết kỹ thuật chỉ ghi vào console.

### AC-11: Phím tắt bật/tắt phụ đề (Đợt 2)
Given một tab có âm thanh đang được chọn
When người dùng nhấn `Alt+Shift+S`
Then phụ đề bật hoặc tắt với cài đặt đã lưu mà không cần mở Popup, kèm thông báo ngắn trên video; phím tắt được ghi trong Popup và đổi được trong trang phím tắt của Chrome.

### AC-12: Báo rõ lần tải đầu tiên (Đợt 3)
Given gói ngôn ngữ chưa có trên máy
When người dùng bật phụ đề
Then giao diện hiện thanh tiến độ và "Lần đầu cần tải gói ngôn ngữ, lần sau sẽ nhanh hơn", không hiện số MB hay phần trăm; khi không biết dung lượng thì dùng thanh chạy không xác định.

### AC-13: Side Panel gọn và đúng nghĩa (Đợt 3)
Given Side Panel rộng 320px trở lên
When người dùng xem lịch sử
Then bộ lọc và nút ẩn/hiện nằm trên tối đa 2 hàng dưới tiêu đề; nút "Hiển thị trên video" chỉ ảnh hưởng video, còn lịch sử luôn hiện cả câu gốc và bản dịch; khi chưa có câu nào thì ẩn ô tìm kiếm, bộ lọc và nút xuất tệp.
Và "Trực tiếp", "Phiên trước", "Tệp → SRT" là ba tab ngang hàng; chuyển tab không huỷ tệp đang xử lý và không làm mất kết quả.

### AC-14: Dễ tiếp cận và nhớ vị trí (Đợt 3)
Given người dùng dùng bàn phím, trình đọc màn hình hoặc đã kéo khung phụ đề
When sử dụng TinySub
Then:
- Mọi chữ đạt tương phản >= 4,5:1 trên mọi màu nền đang dùng, gồm trạng thái hover ở giao diện sáng và tối.
- Phụ đề đang chạy không nằm trong vùng `aria-live`; chỉ trạng thái và thông báo ngắn được đọc lên.
- Khung phụ đề di chuyển được bằng phím mũi tên khi đang focus, và nút đặt lại vị trí hiện khi focus.
- Vị trí đã kéo được nhớ sau khi tải lại trang.

### AC-15: Giao diện sáng và tối
Given máy đang để màu sáng hoặc tối
When người dùng mở Popup hoặc Side Panel
Then giao diện theo màu của máy ngay từ lần vẽ đầu; nút mặt trăng hoặc mặt trời cạnh nút ngôn ngữ đổi màu ngay, áp dụng cho mọi trang TinySub đang mở và được nhớ cho lần sau. Khi bấm về đúng màu của máy thì giao diện lại đi theo máy. Khung phụ đề trên video không đổi.

## Technical Constraints

- Không thêm quyền trong manifest; tên và URL tab chỉ đọc khi người dùng mở Popup hoặc nhấn phím tắt (`activeTab`).
- Lịch sử chỉ lưu trên máy, không lưu phiên của cửa sổ ẩn danh.
- Tuân thủ `ui-no-jargon`: không lộ MB, phần trăm hay tên kỹ thuật trong trạng thái tải và lỗi.
- Giữ `layer-order`, file <= 350 dòng, hàm <= 60 dòng, không `any`, không thêm thư viện.
- Dữ liệu và cài đặt đã lưu từ bản cũ vẫn đọc được.

## Out of Scope

- Đồng bộ lịch sử lên đám mây hoặc giữa các máy.
- Chạy phụ đề đồng thời trên nhiều tab.
- Thay đổi mô hình nhận diện, bộ dịch hoặc màn hình "Tệp → SRT".

## Open Questions

- [x] Lịch sử lưu lâu dài trên máy hay chỉ tới khi đóng trình duyệt? **Đã chốt 2026-12-31:** lưu lâu dài trong `chrome.storage.local`, giữ 10 phiên gần nhất, có nút "Xoá tất cả".

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m5-ux-reliability · Rà soát giao diện ngày 2026-12-31 (chụp 9 trạng thái Popup/Side Panel, đo Overlay bằng dữ liệu giả lập, đọc code) cho... · review: code, test · chi tiết: .history/2026-12-31-m5-ux-reliability
- 2026-12-31 · m6-readable-live-captions · Người dùng thử ngày 2026-12-31 góp ý: các câu thoại dính vào nhau, chữ đang hiện bị sửa liên tục, câu cũ và câu mới đ... · review: code, test · chi tiết: .history/2026-12-31-m6-readable-live-captions
- 2027-01-01 · m7-accurate-timing-and-search · Mốc trong lịch sử lấy theo lúc nhận diện xong nên trễ 1,7 tới 5,6 giây so với lúc câu được nói: bấm vào câu thì tua q... · review: code, test · chi tiết: .history/2027-01-01-m7-accurate-timing-and-search
- 2027-01-02 · light-and-dark-theme · Giao diện đã có màu tối nhưng chỉ đi theo cài đặt của máy. Người dùng muốn tự chọn sáng hay tối ngay trong TinySub. · review: review.md · chi tiết: .history/2027-01-02-light-and-dark-theme
