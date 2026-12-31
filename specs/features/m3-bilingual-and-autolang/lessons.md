# Lessons: m3-bilingual-and-autolang

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m3-bilingual-and-autolang

- Always inspect the actual WASM C header (`include/tinylid.h`) and binary exports (`WebAssembly.Module.exports`) rather than relying on secondary summaries: `tinylid_load(ptr, len)` takes 2 arguments (no error buffer), unlike `tinyasr_load`.
- Split `offscreen.ts` responsibilities early (`offscreen-audio.ts`, `offscreen-worker.ts`, `live-translator.ts`) so each module stays well under 350 lines and remains independently readable as milestones accumulate.
- Handle Chrome Built-in `Translator` downloads via a two-phase pattern: Popup/Side Panel calls `prepareTranslationPack()` inside a direct user click gesture when `'downloadable'`, while `offscreen.ts` runs live translation continuously once `'available'` (and reports `'needs_download'` when `Auto` discovers a new language mid-session).

## 2026-12-31 · m3-i18n-and-sentence-translation

- Translating full merged sentences after `mergeCommittedCue` (replacing partial translations via `setCueTranslation`) produces far more natural on-device NMT output than translating short 3–5 word ASR commit fragments and concatenating the results.
- Keeping a pure zero-dependency `src/domain/i18n.ts` dictionary lets Popup, Side Panel, Service Worker toasts, and the zero-React IIFE `content-overlay.js` stay 100% localized in lockstep without duplicating strings or bloating bundle sizes.

## 2026-12-31 · m3-gemini-nano-translation

- Never feed tentative uncommitted ASR tails (`liveLine`) into a live translator: transient homophones (e.g. `"no"` before `"know"` resolves) produce jarring mistranslations that disappear when translating finalized `committedLine` and merged sentences only.
- When using Chrome Built-in `LanguageModel` (Gemini Nano) for long-running subtitle sessions, prime one base session with `initialPrompts` and call `baseSession.clone()` per translation (destroying the clone in `finally`) so token usage remains O(1) across multi-hour videos.
- Do not pass `expectedOutputs: [{ type: 'text', languages: ['vi'] }]` to `LanguageModel.availability()` since Chrome's Prompt API language whitelist currently lags behind Gemini Nano's actual multilingual capabilities; check default `availability()` and let the system prompt direct target language output, with Chrome `Translator` as instant fallback.

## 2026-12-31 · m3-translation-mode-and-fast-start

- Always decouple local ASR startup (`TinyASR`) from heavy on-device LLM warm-up (`LanguageModel.create`): starting audio capture and entering `'listening'` immediately while warming up Gemini Nano asynchronously eliminates the 2–6 s perceived startup delay without sacrificing translation quality.
- Any async session initialization that allocates heavy GPU/RAM resources (`LanguageModel.create`, `Translator.create`) must guard its completion with a monotonic sequence token (`configSeq`) and call `session.destroy()` if `dispose()` or a mode switch occurred while the promise was in flight.

## 2026-12-31 · m3-subtitle-display-visibility

- Caching `lastPayload` and `lastStatus` inside `SubtitleOverlayController` enables instant live visual updates when toggling subtitle visibility modes (`Cả hai` / `Chỉ gốc` / `Chỉ dịch` / `Ẩn`) even while a video is paused or between spoken sentences.
- Separating stored `displayMode` from `resolveEffectiveDisplayMode(displayMode, translateTo)` ensures turning translation temporarily off never loses the user's preferred bilingual visibility mode when translation is turned back on.

## 2026-12-31 · m5-ux-reliability

- Phần tử gắn vào trong `<video>`, iframe hoặc host của Shadow DOM không được vẽ. Khung phụ đề phải nằm ở lớp trên cùng (Popover API) và mở lại mỗi lần fullscreen đổi.
- Chrome chỉ nhận chuột bên trong phần tử fullscreen, nên ưu tiên đặt khung trong đó và chỉ đưa ra `body` khi nó không được vẽ.
- Một số trình phát chỉ phát `webkitfullscreenchange`, nên phải nghe cả hai sự kiện.
- Stream ID của tabCapture hết hạn sau vài giây: phải mở âm thanh ngay, trước khi tải tài nguyên, nếu không lần tải đầu trên mạng chậm sẽ lỗi.
- Service worker có thể ngủ khi video im lặng lâu, nên offscreen phải nhắn định kỳ cho nó khi phiên đang chạy.
- State của một tab trong Side Panel mất khi component bị gỡ. Việc chạy lâu phải giữ component và chỉ ẩn đi.
- Chrome chạy ẩn không gửi được phím tắt của extension, nên phần này luôn cần người bấm thử.

## 2026-12-31 · m6-readable-live-captions

- Bật cách ly trang (COOP và COEP) để chạy nhiều luồng làm offscreen không dùng được stream ID do background lấy, nên phím tắt không thu được âm. Muốn thử lại phải giải quyết việc này trước.
- ASR luôn thêm dấu chấm tạm ở cuối phần đang đoán. Chỉ coi là hết câu khi còn từ phía sau hoặc khi câu đã được chốt.
- Tiếng Nhật được trả về thành một "từ" dài cả câu, nên phải tự tách từ trước khi so sánh hay chia trang.
- Khi giữ chữ lại cho ổn định phải đo cả độ trễ từng từ trên bản một luồng, không chỉ đếm số lần chữ bị sửa.
- Tìm kỹ (beam 4) tăng gấp đôi độ trễ của phụ đề trực tiếp, và gợi ý bằng tiêu đề không có tác dụng với beam 1.
- Gộp âm thanh đang chờ không giúp bộ nhận diện chạy kịp hơn vì nó vẫn đoán đủ số lần.
