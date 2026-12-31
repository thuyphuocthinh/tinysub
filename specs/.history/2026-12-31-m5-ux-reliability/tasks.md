# Tasks: m5 ux reliability

> **Micro-Phasing Rules & Phase Delta Protocol**:
> 1. Limit each task item to creating or modifying at most 2-3 files.
> 2. Before modifying code for each Phase: AI MUST generate a Delta Artifact preview (showing new code `+`, modified `~`, deleted `-`) for user review via chat.
> 3. Only implement changes to disk after the user explicitly approves ("proceed" / "go ahead").
> 4. Do not auto-commit git between phases. After completing each Phase: run tests/lint, update tasks.md, and wait for the next Phase instruction.
> 5. Never one-shot all phases in a single turn.
>
> Làm hết các mục `[Đ1]` qua 4 phase rồi mới sang `[Đ2]` và `[Đ3]`.

## Phase 1: Setup

- [x] [Đ1] Thêm trạng thái `detecting`, trường `videoKey`/`startedAt`, thông điệp khôi phục và chữ VI/EN trong `tinyasr.types.ts`, `i18n.ts` `[Phục vụ AC-1, AC-2, AC-3]`
- [x] [Đ1] Tách `overlay-drag.ts` khỏi `content-overlay.ts`, giữ nguyên hành vi `[Phục vụ AC-4, AC-5]`
- [x] [Đ2] Tách `session-controller.ts` khỏi `background.ts`, giữ nguyên hành vi `[Phục vụ AC-6, AC-11]`
- [x] [Đ2] Thêm lệnh phím tắt và `_locales` `[Phục vụ AC-11]`
- [x] [Đ2] Bấm thử phím tắt trên Chrome thật (Chrome chạy ẩn không gửi được phím tắt của extension) `[Phục vụ AC-11]`

## Phase 2: Logic

- [x] [Đ1] Viết `transcript-history.ts` và nối vào `session-store.ts`, `background.ts` `[Phục vụ AC-1, AC-2]`
- [x] [Đ1] Gửi `detecting` từ `offscreen.ts` `[Phục vụ AC-3]`
- [x] [Đ1] Neo chữ mới nhất trong `overlay-dom.ts`, `overlay-styles.ts` `[Phục vụ AC-4]`
- [x] [Đ1] Tự ẩn khi im lặng trong `content-overlay.ts` `[Phục vụ AC-5]`
- [x] [Đ2] Đổi ngôn ngữ khi đang chạy trong `offscreen.ts`, `session-controller.ts` `[Phục vụ AC-6]`
- [x] [Đ2] Mã lỗi thay cho câu lỗi trong `offscreen.ts`, `tab-bridge.ts`, `i18n-errors.ts` `[Phục vụ AC-10]`
- [x] [Đ3] Báo tiến độ tải trong `asset-cache.ts`, `offscreen-worker.ts` `[Phục vụ AC-12]`
- [x] [Đ3] Nhớ vị trí, di chuyển bằng phím và chỉnh `aria-live` trong `overlay-drag.ts`, `overlay-dom.ts` `[Phục vụ AC-14]`

## Phase 3: UI / API

- [x] [Đ1] Side Panel: phiên trước, hoàn tác, đủ trạng thái Loading/Empty/Success/Error `[Phục vụ AC-1, AC-2]`
- [x] [Đ1] Popup, `StatusPill`: trạng thái chờ tiếng nói `[Phục vụ AC-3]`
- [x] [Đ2] Popup: mở khoá ngôn ngữ, báo phụ đề ẩn, báo tab khác `[Phục vụ AC-6, AC-7, AC-8]`
- [x] [Đ2] Nút Nhanh/AI, thông báo lỗi và gợi ý phím tắt `[Phục vụ AC-9, AC-10, AC-11]`
- [x] [Đ3] Thanh tiến độ, bố cục Side Panel, màu chữ trong `tokens.css` `[Phục vụ AC-12, AC-13, AC-14]`

## Phase 4: Tests

- [x] [Đ1] 4A: Viết `test-cases.md` `[Phục vụ AC-1 đến AC-5]`
- [x] [Đ2] 4A: Bổ sung `test-cases.md` `[Phục vụ AC-6 đến AC-11]`
- [x] [Đ3] 4A: Bổ sung `test-cases.md` `[Phục vụ AC-12 đến AC-14]`
- [x] [Đ1] 4B: Test tiếp tục/cất phiên, thay câu trùng, hoàn tác, trạng thái `detecting`, bộ đếm tự ẩn; đo lại 9 tổ hợp khung trên Chrome `[Phục vụ AC-1 đến AC-5]`
- [x] [Đ2] 4B: Test đổi ngôn ngữ liên tiếp, mã lỗi VI/EN, trạng thái tab khác, lệnh phím tắt `[Phục vụ AC-6 đến AC-11]`
- [x] [Đ3] 4B: Test tiến độ có/không có dung lượng, tương phản màu, nhớ vị trí `[Phục vụ AC-12 đến AC-14]`
- [x] Mỗi đợt: chạy `arch`, `typecheck`, `lint`, `test`, `hygiene`, `build` và thử trên video thật `[Phục vụ AC-1 đến AC-14]`
