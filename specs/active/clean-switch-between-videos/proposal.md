# Proposal: clean switch between videos

> **Affects**: m2-sidepanel-seek-bookmarks

## Why

Chuyển sang video mới mà Side Panel vẫn còn câu của video cũ, lại hiện "Chưa có lịch sử phụ đề" dù phụ đề đang chạy. Nguyên nhân: sau khi tua lại, nhiều câu nhận chung một mã, nên giao diện không gỡ được câu cũ và bản dịch của câu này ghi đè câu kia.

## What

Mỗi câu một mã riêng, kể cả dữ liệu cũ đã lưu. Câu nói dở của video cũ ở lại phiên cũ. Đang nghe thì không hiện lời mời bật phụ đề.
