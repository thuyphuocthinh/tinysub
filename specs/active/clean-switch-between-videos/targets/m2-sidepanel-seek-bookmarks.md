# Spec: m2-sidepanel-seek-bookmarks

> **Decisions**:
> **Contracts**:

## Overview

Milestone 2 bổ sung **Side Panel lịch sử phụ đề trực tiếp** cho **TinySub**, cho phép người xem bài giảng, hội thảo hoặc video dài tra cứu lại các câu đã nói theo dòng thời gian, bấm vào từng câu để tua nhanh video về đúng thời điểm (**Click-to-Seek**), ghim các đoạn quan trọng bằng nút hoặc phím tắt `Alt+B` (**Bookmarks**), và xuất toàn bộ phụ đề hoặc ghi chú ra tệp `.srt`, `.vtt` và `.md` ngay trên máy.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a viewer watching a long technical talk or lecture, I want a Side Panel showing every committed subtitle line with its timestamp so that I can search back through what was said without rewinding blindly.
- As a learner reviewing key moments, I want to click any transcript line to jump the active `<video>`/`<audio>` directly to that cue's `startSec` (**Click-to-Seek**).
- As a focused viewer, I want to press `Alt+B` (even when Side Panel is closed) or click a bookmark icon to star important cues, filter to Bookmarks only, and receive immediate confirmation feedback.
- As a note-taker or creator, I want to export the session transcript into valid `.srt`, `.vtt` (≤ 42 chars/line, max 2 lines/cue), or `.md` notes completely offline.

## Acceptance Criteria

### AC-1: MV3 Side Panel Declaration, Open Trigger & Clean Build Boundary
Given the extension uses Manifest V3 with an existing Popup (`popup.html`)
When updating `public/manifest.json`, `scripts/build.mjs`, and `src/ui/popup/popup-app.tsx`
Then:
- `manifest.json` declares `"sidePanel"` permission, `"side_panel": { "default_path": "sidepanel.html" }`, and `"commands"` with `"bookmark-current-cue"` (`Alt+B`).
- Popup provides a clear button calling `chrome.sidePanel.open({ windowId })` synchronously inside the click handler (preserving the user gesture).
- `pnpm build` emits `dist/sidepanel.html` + `dist/sidepanel.js`, keeps `dist/content-overlay.js` a pure zero-React IIFE, and `pnpm arch` passes with 0 violations.

### AC-2: Sentence-Merged Timestamped Cues & Session Persistence
Given TinyASR emits streaming `commit` / `replace` / `partial` events in `offscreen.ts`
When `background.ts` receives committed text chunks for an active tab
Then:
- `src/domain/cue-builder.ts` merges short consecutive non-terminal fragments into readable sentence cues (≤ 110 chars) while preserving the earliest `startSec` and updated `endSec`.
- `background.ts` queries the active tab's `<video>`/`<audio>` position at the moment each line was spoken via `OVERLAY_GET_VIDEO_TIMES` (see `m7-accurate-timing-and-search` AC-1; falling back gracefully to session elapsed time with `seekable: false` when no media element exists) and persists the session transcript in `chrome.storage.session` so Side Panel updates reactively via `chrome.storage.onChanged` and survives Service Worker sleep. Restarting subtitles resumes or archives the previous session instead of erasing it (see `m5-ux-reliability` AC-1).

### AC-3: Click-to-Seek & `Alt+B` Bookmark Shortcut With Visual Confirmation
Given committed cues exist in the active session
When the user clicks a seekable cue in Side Panel OR triggers `Alt+B` (`chrome.commands.onCommand`) OR clicks a cue's bookmark button
Then:
- Clicking a seekable cue sends `SEEK_TAB_VIDEO` → `OVERLAY_SEEK` to set `media.currentTime = Math.max(0, startSec)` and shows a brief Shadow DOM toast (`"Tua tới MM:SS"`).
- Pressing `Alt+B` bookmarks the line on screen (see AC-10) in `chrome.storage.session` and displays a subtle Shadow DOM toast (`"Đã ghim câu phụ đề"`), while toggling a cue's bookmark button updates `bookmarked` state immediately.

### AC-4: Pure Offline Exporters (`.srt`, `.vtt`, `.md`)
Given a list of `TranscriptCue[]` in `src/domain/subtitle-exporter.ts`
When exporting to `.srt`, `.vtt`, or `.md`
Then:
- `exportToSrt` formats timestamps as `HH:MM:SS,mmm` and wraps/splits cues strictly to ≤ 42 characters per line and max 2 lines per cue with proportional timing.
- `exportToVtt` emits a valid `WEBVTT` header with `HH:MM:SS.mmm` timestamps following the same 42×2 wrapping rule.
- `exportToMarkdown` formats timestamped `[MM:SS]` notes highlighting bookmarked entries (`★`) and supports a `bookmarksOnly` filter.

### AC-5: Side Panel UI Completeness, Search, Filter & Clean Code Hygiene
Given a user opens `sidepanel.html`
When viewing, searching, filtering (`Tất cả` / `Đã ghim`), bookmarking, or exporting cues
Then:
- Side Panel reuses `src/ui/styles/tokens.css` and `src/ui/components/` (`Button`, `SegmentedGroup`, `InlineAlert`) with zero raw `<select>`/`<input type="range">`, WCAG AA ≥ 4.5:1 contrast, `:focus-visible` states, and `tabular-nums` timestamps.
- All 4 UI states (**Loading**, **Empty** [no cues / no bookmarks / no search matches], **Success** with auto-scroll & live preview, **Error**) render clearly in plain Vietnamese without technical jargon.
- `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `npx speckit-ai hygiene` pass with 0 errors and 0 warnings.

### AC-6: Replay inside an embedded player of the same site
Given video nằm trong khung nhúng cùng trang với tab
When một câu được chốt
Then câu đó mang mốc của video và bấm vào là tua được, không cần hỏi thêm quyền.

### AC-7: Ask once for a player from another site
Given phụ đề đang chạy và trình phát nằm trong khung nhúng của trang khác
When người dùng mở tab "Trực tiếp"
Then Side Panel hiện một thông báo nhỏ ghi tên trang đó, nói rõ quyền chỉ dùng để tua video, kèm nút "Cho phép" và "Để sau"; hộp hỏi của Chrome chỉ hiện sau khi bấm "Cho phép", và lần sau gặp lại trang đó thì không hỏi nữa.

### AC-8: After the answer
Given thông báo xin phép đang hiện
When người dùng đồng ý
Then các câu từ lúc đó trở đi tua được; câu ghi trước đó giữ nguyên và chú thích nói rõ vì sao chưa tua được. Nếu từ chối hoặc chọn "Để sau" thì phụ đề vẫn chạy bình thường và không hỏi lại trong phiên đó.

### AC-9: No new permission at install
Given người dùng cài hoặc cập nhật TinySub
When Chrome hiện danh sách quyền
Then không có quyền nào mới; phần chạy trong khung nhúng chỉ đọc vị trí và tua video, không đọc nội dung trang và không gửi gì ra ngoài.

### AC-10: Save the line on screen
Given người dùng bấm `Alt+B` khi một câu đang hiện trên video
When câu đó chưa được lưu vào lịch sử
Then đúng câu đó được ghim ngay khi được lưu, kể cả khi dừng phụ đề trước lúc đó; không câu nào khác bị ghim thay. Thông báo trên video cho thấy vài chữ của câu được ghim. Nếu câu đã lưu thì ghim ngay như trước.

### AC-11: Review a past session
Given một phiên cũ có câu đã ghim
When người dùng mở phiên đó
Then có nút lọc chỉ câu đã ghim, và tệp xuất đi theo bộ lọc; có nút mở lại video ở tab mới. Phiên không biết địa chỉ video thì không có nút này. Không lưu thêm dữ liệu nào so với trước.

### AC-12: Bilingual study sheet
Given danh sách câu ở tab Trực tiếp, phiên cũ hoặc phụ đề từ tệp
When người dùng xuất trang ôn
Then tải về một tệp mở được bằng trình duyệt: mỗi câu một hàng, có mốc giờ, câu gốc bên trái và câu dịch bên phải, câu đã ghim được đánh dấu, in ra được. Tệp không chứa script, không tải gì từ mạng. Câu chưa có bản dịch vẫn hiện câu gốc. `.srt`, `.vtt`, `.md` vẫn còn.

### AC-14: Clean switch between videos
Given phụ đề đang chạy và người dùng chuyển sang video khác mà trang không tải lại
When Side Panel mở phiên mới
Then không còn câu nào của video cũ trong danh sách; câu nói trước khi chuyển được lưu vào phiên cũ dù nhận diện xong sau, và lời của hai video không dính thành một câu. Mỗi câu có mã riêng nên bản dịch không ghi nhầm câu. Đang nghe mà chưa có câu nào thì không hiện lời mời bật phụ đề.

## Technical Constraints

- Pure domain logic (`src/domain/cue-builder.ts`, `src/domain/subtitle-exporter.ts`) must have zero Chrome API or React dependencies.
- Keep `src/extension/content-overlay.ts` pure zero-React Vanilla TypeScript IIFE; keep all files ≤ 350 lines and all functions ≤ 60 lines.
- Export downloads must use client-side `Blob` + `<a download>` in Side Panel so no additional `"downloads"` permission is required.
- Never request `"tabs"` or `"<all_urls>"` permissions; pass active tab title from Popup when starting a session.

## Out of Scope

- On-device bilingual translation (`window.Translator`) and `tinylid` auto language detection (deferred to M3).
- Drag-and-drop offline audio/video file transcription Studio (deferred to M4).
- Long-term IndexedDB transcript library across closed browser sessions (out of M2 scope; recent sessions are covered by `m5-ux-reliability` AC-1).

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m2-sidepanel-seek-bookmarks · Live subtitles disappear once spoken. Viewers watching long lectures, talks, or meetings need a persistent Side Panel... · review: code, test · chi tiết: .history/2026-12-31-m2-sidepanel-seek-bookmarks
- 2026-12-31 · m5-ux-reliability · Rà soát giao diện ngày 2026-12-31 (chụp 9 trạng thái Popup/Side Panel, đo Overlay bằng dữ liệu giả lập, đọc code) cho... · review: code, test · chi tiết: .history/2026-12-31-m5-ux-reliability
- 2026-12-31 · m6-readable-live-captions · Người dùng thử ngày 2026-12-31 góp ý: các câu thoại dính vào nhau, chữ đang hiện bị sửa liên tục, câu cũ và câu mới đ... · review: code, test · chi tiết: .history/2026-12-31-m6-readable-live-captions
- 2027-01-01 · m7-accurate-timing-and-search · Mốc trong lịch sử lấy theo lúc nhận diện xong nên trễ 1,7 tới 5,6 giây so với lúc câu được nói: bấm vào câu thì tua q... · review: code, test · chi tiết: .history/2027-01-01-m7-accurate-timing-and-search
- 2027-01-01 · replay-on-embedded-players · Nhiều web phim nhúng trình phát từ một trang khác. TinySub vẫn ra phụ đề nhưng không với tới video bên trong, nên bấm... · review: code, test · chi tiết: .history/2027-01-01-replay-on-embedded-players
- 2027-01-01 · first-run-and-review · Rà ngày 2027-01-01 bằng cách chạy bản 0.3.5 trên hồ sơ Chrome trắng như một người mới, và đo trên 20 đoạn video thật ... · review: review.md · chi tiết: .history/2027-01-01-first-run-and-review
