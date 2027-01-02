# Proposal: original line never waits

> **Affects**: m6-readable-live-captions

## Why

Người dùng xem bản 0.3.5 và thấy phụ đề chậm hơn 0.3.3. So mã hai bản thì đường đi của dòng gốc chỉ khác một chỗ: từ 0.3.5 dòng gốc chờ dòng dịch tối đa 0,8 giây để hai dòng cùng sang câu mới. Người xem thấy rõ độ trễ này hơn là thấy lợi ích.

## What

Bỏ phần chờ. Dòng gốc hiện ngay như 0.3.3; dòng dịch cũ vẫn mờ đi khi ở lại quá 0,8 giây.
