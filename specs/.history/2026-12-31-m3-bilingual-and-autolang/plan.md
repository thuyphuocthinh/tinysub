# Plan: m3-bilingual-and-autolang

## Approach

Implement M3 cleanly across tiny-sub-extension's unidirectional layers (`domain -> engine -> extension | ui`) with zero new manifest permissions and zero third-party cloud APIs:

1. **Pure Domain Contracts & Bilingual Policy (`src/domain/`):**
   - Extend `tinyasr.types.ts` with `TinyAsrInputLanguage` (`'auto' | TinyAsrLanguageCode`), `TranslationTargetLanguage` (`'off' | TinyAsrLanguageCode`), `TranslationState`, `translatedLine`/`translatedText`, and `lid` worker events/commands.
   - Add `src/domain/translation-policy.ts` to map TinyASR codes to Chrome Translator BCP-47 tags (`zh-Hans` -> `zh`), skip identical source/target pairs, and map `tinylid` detected codes to supported `LANGUAGE_PACKS`.
   - Extend `src/domain/cue-builder.ts` and `src/domain/subtitle-exporter.ts` to attach/export `translatedText` cleanly.
2. **WASM TinyLID & On-Device Translator Engine (`src/engine/`):**
   - Add `src/engine/tinylid-wasm.bridge.ts` binding the exact `tinylid.h` exports already inside `tinyasr-relaxed.wasm` / `tinyasr.wasm` (reusing `silero_vad.onnx`).
   - Extend `src/engine/asset-cache.ts` (`loadLidModelBuffer`) and `src/engine/tinyasr-wasm.bridge.ts` (`TinyAsrWorkerController` auto-detect buffering + PCM replay).
   - Add `src/engine/translator.service.ts` wrapping standard `globalThis.Translator` with availability checks, gesture-safe `prepareTranslationPack()`, throttled + LRU-cached live translation, and deterministic `destroy()` cleanup.
3. **Extension Wiring & Reusable UI (`src/extension/`, `src/ui/`):**
   - Update `offscreen.ts`, `background.ts`, `session-store.ts`, `content-overlay.ts`, and `overlay-styles.ts` for `auto` language detection, live & cue-level translation, and the bilingual overlay line.
   - Update Popup (`popup-app.tsx`, `use-popup-session.ts`) with `Auto` in the language `<Select>`, a second `<Select>` for `"Dịch sang (Song ngữ)"`, and gesture-safe `prepareTranslationPack()` before starting.
   - Update Side Panel (`cue-card.tsx`, `sidepanel-app.tsx`, `use-sidepanel-transcript.ts`) to display `translatedText`, detected language badge, and a one-click `"Tải gói dịch"` button when `translationState === 'needs_download'`.

## New Files

- `src/domain/translation-policy.ts` — Pure BCP-47 normalization, supported LID candidate list, and translation eligibility helpers.
- `src/engine/tinylid-wasm.bridge.ts` — Typed WASM bridge for `tinylid_load`, `tinylid_set_vad`, `tinylid_detect`, `tinylid_free`.
- `src/engine/translator.service.ts` — Typed Chrome Built-in `Translator` API wrapper with availability check, LRU cache, and clean lifecycle teardown.
- `src/domain/__tests__/translation-policy.spec.ts` — Unit tests for translation policy & bilingual export formatting.
- `src/engine/__tests__/tinylid-and-translator.spec.ts` — Unit tests mocking WASM exports & `globalThis.Translator` covering memory safety, auto-detect, availability states, and LRU cache.

## Modified Files

- `src/domain/tinyasr.types.ts` — Add `'auto'`, `translateTo`, `TranslationState`, `translatedLine`, `translatedText`, `tinylid` URLs, and LID/translation messages.
- `src/domain/cue-builder.ts` & `src/domain/subtitle-exporter.ts` — Attach `translatedText` to cues and include translations cleanly in `.srt`/`.vtt`/`.md`.
- `src/engine/asset-cache.ts` & `src/engine/tinyasr-wasm.bridge.ts` — Load/cache `tinylid.bin.gz` and support `'detect_lang'` buffering + PCM replay in `TinyAsrWorkerController`.
- `src/extension/session-store.ts`, `offscreen.ts`, `background.ts`, `content-overlay.ts`, `overlay-styles.ts` — Orchestrate auto-lang detection, live/cue translation, and bilingual Shadow DOM overlay.
- `src/ui/popup/use-popup-session.ts`, `popup-app.tsx` & `src/ui/sidepanel/use-sidepanel-transcript.ts`, `cue-card.tsx`, `sidepanel-app.tsx` — Add `Auto` language option, target translation `<Select>`, gesture-safe pack download, and bilingual display.

## Dependencies

- None (reuses existing TinyASR WASM binary, React 19, Tailwind CSS v4, Lucide, Vitest).

## Risks & Mitigations

1. **Chrome `Translator` API unavailable on older Chrome / Edge or unsupported language pairs:** *Mitigation:* Always feature-detect `'Translator' in globalThis` and check `Translator.availability()`, gracefully falling back to `'unavailable'` with a subtle `<InlineAlert>` while keeping original live subtitles 100% functional.
2. **User-gesture requirement when downloading a newly detected `Auto` language's translation pack:** *Mitigation:* When `Auto` finishes detecting e.g. `ja` in `offscreen.ts` and `Translator.availability({ sourceLanguage: 'ja', targetLanguage: 'vi' })` returns `'downloadable'`, set `translationState = 'needs_download'` so Popup/Side Panel shows a one-click `<Button>` that calls `Translator.create()` inside a real user gesture and signals `offscreen` to resume translation.
3. **Overlay vertical height with 2 languages:** *Mitigation:* Clamp original line cleanly and render `.ts-translated` slightly smaller (`0.88em`) with high-contrast soft Teal (`#CCFBF1`) and `-webkit-line-clamp: 2`, updating video anchor positioning automatically.
