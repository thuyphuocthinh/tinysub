# Spec: m3-bilingual-and-autolang

> **Decisions**:
> **Contracts**:

## Overview

Milestone 3 nâng cấp **TinySub** với hai khả năng chạy hoàn toàn trên thiết bị (miễn phí, không cần API key): (1) **Tự động nhận diện ngôn ngữ nói (`Auto`)** bằng module `tinylid` (~3.88 MB) có sẵn trong `TinyASR` WASM để tự chọn gói ngôn ngữ phù hợp; và (2) **Phụ đề song ngữ trực tiếp** bằng Chrome Built-in `Translator` API (`self.Translator`) hiển thị đồng thời câu gốc và câu dịch trên cả Overlay video, Side Panel và tệp xuất `.srt`/`.vtt`/`.md`.

## Feature Type

<!-- Check one to determine which review steps are required -->
- [ ] Small bugfix (< 30 min) — commit message only, no spec needed
- [ ] Simple UI / Logic feature — basic review
- [x] Feature with API / business logic — + test review
- [ ] Sensitive feature (auth, payment, data export) — + security review
- [ ] Large refactor — + performance review

## User Stories

- As a viewer opening videos in different languages (English, Vietnamese, Japanese, Korean…), I want an `Auto` language option so that TinySub detects the spoken language automatically and loads the right model without manual switching.
- As a language learner or international viewer, I want on-device bilingual subtitles (original + translated line) displayed cleanly on both the video overlay and Side Panel without sending text to third-party servers.
- As a user on a browser without an installed translation pack or on an older Chrome version, I want graceful one-click pack download inside a user gesture or a clear plain-Vietnamese fallback notice without disrupting live transcription.

## Acceptance Criteria

### AC-1: Domain Contracts, `Auto` Language Option & Bilingual Settings
Given the existing domain types in `src/domain/tinyasr.types.ts`
When extending settings, cues, overlay payloads, and worker commands for M3
Then:
- `TinyAsrInputLanguage = 'auto' | TinyAsrLanguageCode` and `TranslationTargetLanguage = 'off' | TinyAsrLanguageCode`.
- `TinySubSettings` adds `translateTo: TranslationTargetLanguage` (defaults to the UI language on first use, see AC-6; a previously saved choice is kept), `translationMode: TranslationMode` (`'ai' | 'fast'`, default `'fast'`; a previously saved choice is kept), `displayMode: SubtitleDisplayMode` (`'both' | 'original' | 'translated' | 'hidden'`, default `'both'`), and `locale: AppLocale` (`'vi' | 'en'`, defaulting from `navigator.language`).
- `SubtitleDisplayPayload` adds optional `translatedLine?: string`, `TranscriptCue` adds optional `translatedText?: string`, and `TabSessionSnapshot` reports `detectedLang: TinyAsrLanguageCode | null`, `translationMode: TranslationMode`, `translationState: TranslationState` (`'off' | 'ready' | 'downloading' | 'needs_download' | 'unavailable'`), and `translationEngine: TranslationEngine` (`'nano' | 'translator' | 'none'`).
- `src/domain/translation-policy.ts` normalizes BCP-47 language codes for Chrome `Translator` API (`zh-Hans` ↔ `zh`, skips when `source === target`), builds sentence-aware overlay translation input (`buildOverlayTranslationSource`), computes pure overlay visibility (`resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode`, `resolveOverlayVisibility`), and stays pure TypeScript with 0 Chrome/React dependencies.
- `src/domain/i18n.ts` provides a complete type-safe `vi` / `en` message dictionary shared across Popup, Side Panel, Background, and Overlay.

### AC-2: On-Device Spoken Language Identification (`tinylid` WASM Bridge)
Given `tinyasr-relaxed.wasm` / `tinyasr.wasm` exports `tinylid_alloc`, `tinylid_dealloc`, `tinylid_load`, `tinylid_free`, `tinylid_set_vad`, `tinylid_detect`
When the user starts subtitles with `lang: 'auto'`
Then:
- `src/engine/asset-cache.ts` fetches `tinylid.bin.gz` (~3.88 MB) with dual-CDN fallback (Hugging Face ↔ GitHub Pages) and caches it in `tinysub-assets-v1`.
- `src/engine/tinylid-wasm.bridge.ts` loads `tinylid.bin`, binds the existing Silero VAD bytes (`tinylid_set_vad`), runs `tinylid_detect` restricted strictly to supported `LANGUAGE_PACKS` codes, and frees linear-memory allocations safely in `finally`.
- `TinyAsrWorkerController` buffers initial 16 kHz PCM during auto-detection, emits `{ type: 'detected_lang', lang, confidence }` once speech is identified, and replays the buffered PCM into the newly started ASR session so opening words are preserved.

### AC-3: On-Device Bilingual Translation (Mode Switch + Non-Blocking Fast Start)
Given the user selects a target language (`translateTo !== 'off'`) and a `translationMode` (`'ai'` or `'fast'`)
When clicking Start or switching translation mode/target in Popup / Side Panel and streaming subtitles in `offscreen.ts`
Then:
- `offscreen.ts` starts TinyASR capture and enters `'listening'` immediately once the ASR model is loaded without awaiting Gemini Nano / Translator warm-up; translator configuration runs asynchronously in the background and begins translating committed lines as soon as ready.
- The live translator only receives committed text and the open words that `CaptionPipeline` has already settled (never raw last guesses) to prevent ASR homophone mistranslations.
- When `translationMode === 'fast'`, `OnDeviceTranslatorService` and `prepareTranslationPack` use Chrome Built-in `Translator` exclusively and never invoke or retain a `LanguageModel` (Gemini Nano) session.
- When `translationMode === 'ai'`, `src/engine/gemini-nano-translator.ts` wraps standard `globalThis.LanguageModel` (Gemini Nano) using `initialPrompts`, low temperature, per-request `clone()` + `destroy()` to prevent context overflow, an abortable timeout, and stale-config sequence cancellation (`configSeq`) so any late session created after `dispose()` or mode switch is destroyed immediately.
- `src/engine/translator.service.ts` automatically falls back to Chrome Built-in `Translator` (`engine: 'translator'`) whenever `LanguageModel` is unavailable, fails, echoes source text, or times out, with LRU caching and clean `destroy()` teardown.
- When a required pack/model is `'downloadable'`, Popup or Side Panel invokes `prepareTranslationPack()` inside a direct user click gesture (without blocking UI on Gemini Nano's large background download); when neither engine is supported, original live subtitles continue unaffected with a calm localized warning.

### AC-4: Bilingual Overlay, Side Panel & Exporter Integration
Given bilingual subtitles are active (`translatedLine` / `translatedText` populated)
When rendering on the video page, Side Panel, or exporting files
Then:
- `content-overlay.ts` renders original and translated lines according to `displayMode` (`'both'`: original + `.ts-translated` beneath; `'original'`: original only; `'translated'`: translated promoted to primary white text while hiding original; `'hidden'`: hides the subtitle box while background capture and Side Panel transcript continue uninterrupted), re-rendering the current line immediately on `OVERLAY_STYLE` updates while staying anchored to the active `<video>` box.
- `CueCard` and `LivePreviewBubble` in Side Panel always show the original and translated lines; `displayMode` only affects the video overlay (see `m5-ux-reliability` AC-13), and Side Panel shows a one-click `"Tải gói dịch"` action if `translationState === 'needs_download'` (e.g. after `Auto` detects a new language).
- `subtitle-exporter.ts` includes `translatedText` cleanly in `.md` notes and optionally in `.srt` / `.vtt` while preserving valid timestamps and clean line wrapping.

### AC-5: Strict Shared UI Library, Clean Code Hygiene & Full Verification
Given the extension UI rules and architecture boundaries
When running `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `npx speckit-ai hygiene`
Then:
- Zero raw `<button>`, `<input>`, `<select>` exist outside `src/ui/components/**`; Popup's language & target-translation pickers reuse `<Select>`, Popup's translation mode picker (`Nhanh & Nhẹ` / `Tự nhiên (AI)`) reuses `<SegmentedGroup>` when `translateTo !== 'off'`, both Popup and Side Panel provide a shared `<SegmentedGroup>` subtitle visibility switcher (`Cả hai` / `Chỉ gốc` / `Chỉ dịch` / `Ẩn`, or `Hiện` / `Ẩn` when translation is Off), and both Popup & Side Panel provide a shared `VI | EN` locale switcher persisted in `chrome.storage.local` and synced live to the Overlay.
- Zero React imports exist outside `src/ui/`; `dist/content-overlay.js` stays a pure zero-React IIFE.
- Unit tests cover `translation-policy.ts`, `tinylid-wasm.bridge.ts`, `translator.service.ts`, and bilingual exports; all gates pass with 0 errors and 0 warnings.

### AC-6: Translation from the first click
Given người mới chưa có cài đặt nào
When mở Popup và bấm "Bật phụ đề trực tiếp" mà không chỉnh gì
Then bản dịch được đặt sẵn theo ngôn ngữ giao diện, phụ đề gốc hiện ngay khi sẵn sàng và gói dịch được tải cùng lúc. Video nói đúng ngôn ngữ đó thì chỉ hiện dòng gốc và không báo lỗi. Người đã có cài đặt thì không bị đổi.

### AC-7: Missing translation pack is never silent
Given dịch đang bật nhưng gói dịch của tiếng trong video chưa có
When phụ đề đang chạy
Then trên video có lời nhắc ngắn chỉ người dùng bấm biểu tượng TinySub để tải, và Popup được mở lại một lần với nút tải; khi gói tải xong thì bản dịch tự hiện, không phải tắt bật lại. Lời nhắc không lặp lại trong cùng phiên. Đang xem toàn màn hình thì chỉ nhắc trên video, không mở Popup che phim. Đóng Popup không làm dừng việc tải.

## Technical Constraints

- Zero additional MV3 manifest permissions required (`Translator` API and `tinylid` WASM run in existing extension contexts).
- Strictly follow `include/tinylid.h` C ABI (`tinylid_load(ptr, len)` 2 args; `tinylid_set_vad(m, ptr, len)` 3 args; `tinylid_detect(m, pcm, n, cand, out, outLen, probPtr)` 7 args).
- `TabSessionSnapshot` reports `detectedLang`, `translationState`, and `translationEngine` (`'nano' | 'translator' | 'none'`) so Side Panel subtly indicates when on-device AI (`AI`) is active.
- Never use deprecated `window.ai.*`; strictly use standard `globalThis.LanguageModel` and `globalThis.Translator`.
- Keep all files ≤ 350 lines and all functions ≤ 60 lines (`speckit-ai hygiene` 0 warnings).

## Out of Scope

- Offline audio/video drag-and-drop file transcription Studio (`tinyasr_file_*`, deferred to M4).
- Cloud translation APIs (Google Translate / DeepL / OpenAI) — M3 is 100% on-device and free.

## Open Questions

## Changelog

<!-- Lines are appended by `speckit-ai done`. Do not edit by hand. -->
- 2026-12-31 · m3-bilingual-and-autolang · Users watching foreign-language videos want zero-cost on-device bilingual subtitles (original + Vietnamese/target lan... · review: code, test · chi tiết: .history/2026-12-31-m3-bilingual-and-autolang
- 2026-12-31 · m3-i18n-and-sentence-translation · Qua trải nghiệm thực tế M3: · review: code, test · chi tiết: .history/2026-12-31-m3-i18n-and-sentence-translation
- 2026-12-31 · m3-gemini-nano-translation · Qua kiểm thử thực tế trên TED Talk: · review: code, test · chi tiết: .history/2026-12-31-m3-gemini-nano-translation
- 2026-12-31 · m3-translation-mode-and-fast-start · Qua trải nghiệm thực tế sau khi tích hợp Chrome Built-in LanguageModel (Gemini Nano): · review: code, test · chi tiết: .history/2026-12-31-m3-translation-mode-and-fast-start
- 2026-12-31 · m3-subtitle-display-visibility · Khi xem video song ngữ hoặc luyện nghe ngoại ngữ, người dùng cần linh hoạt ẩn/hiện từng lớp phụ đề trực tiếp trên vid... · review: code, test · chi tiết: .history/2026-12-31-m3-subtitle-display-visibility
- 2026-12-31 · m5-ux-reliability · Rà soát giao diện ngày 2026-12-31 (chụp 9 trạng thái Popup/Side Panel, đo Overlay bằng dữ liệu giả lập, đọc code) cho... · review: code, test · chi tiết: .history/2026-12-31-m5-ux-reliability
- 2026-12-31 · m6-readable-live-captions · Người dùng thử ngày 2026-12-31 góp ý: các câu thoại dính vào nhau, chữ đang hiện bị sửa liên tục, câu cũ và câu mới đ... · review: code, test · chi tiết: .history/2026-12-31-m6-readable-live-captions
- 2027-01-01 · fast-translation-by-default · pnpm bench translation-ai trên bản 0.3.2 cho thấy chế độ AI dịch sang tiếng Việt kém chế độ Nhanh 4–10 điểm chrF ở cả... · review: code, test · chi tiết: .history/2027-01-01-fast-translation-by-default
- 2027-01-01 · first-run-and-review · Rà ngày 2027-01-01 bằng cách chạy bản 0.3.5 trên hồ sơ Chrome trắng như một người mới, và đo trên 20 đoạn video thật ... · review: review.md · chi tiết: .history/2027-01-01-first-run-and-review
