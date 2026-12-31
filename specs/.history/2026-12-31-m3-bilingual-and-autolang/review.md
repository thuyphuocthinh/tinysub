# Review: m3-bilingual-and-autolang

## 5a. Code Review

- **Architecture & Boundaries (`pnpm arch`):** 45 modules, 112 dependencies, 0 violations. `src/domain/translation-policy.ts` remains pure TypeScript, `src/engine/` (`tinylid-wasm.bridge.ts`, `lid-audio-buffer.ts`, `translator.service.ts`) stays decoupled from `extension/` and `ui/`, and `src/extension/` (`offscreen-audio.ts`, `offscreen-worker.ts`, `live-translator.ts`, `offscreen.ts`, `background.ts`, `content-overlay.ts`) stays strictly zero-React (`dist/content-overlay.js` is 11.18 kB pure IIFE).
- **Exact WASM ABI & Memory Safety:** `TinyLidWasmBridge` matches `include/tinylid.h` from `dkaraush/tinyasr` verbatim (`tinylid_load(ptr, len)`, `tinylid_set_vad(m, ptr, len)`, `tinylid_detect(m, pcm, n, cand, out, len, probPtr)`), reuses the existing `tinyasr-relaxed.wasm` / `tinyasr.wasm` binary & `silero_vad.onnx`, and frees all linear-memory buffers in `finally`. `LidAudioBuffer` replays the opening speech buffer into TinyASR once language detection succeeds so opening words are preserved.
- **Chrome Built-in `Translator` API & Gesture Compliance:** Uses standard `globalThis.Translator` (not deprecated `window.ai.translator`). `prepareTranslationPack()` executes inside direct Popup/Side Panel click gestures for `'downloadable'` packs, while `LiveSubtitleTranslator` / `OnDeviceTranslatorService` runs continuously in `offscreen.ts` with 350ms throttling, monotonic sequence guards, LRU caching, and `destroy()` teardown.
- **Shared UI Library & Clean Code Hygiene:** Zero raw `<button>`, `<input>`, or `<select>` outside `src/ui/components/**` (enforced by ESLint). All files ≤ 350 lines and all functions ≤ 60 lines (`npx speckit-ai hygiene` passed with 0 errors and 0 warnings). Zero new MV3 permissions required.

## 5b. Test Review

- Designed `specs/active/m3-bilingual-and-autolang/test-cases.md` (`TC-01` → `TC-08`).
- `pnpm test` (`vitest run`): 5 test files / 20 tests passed (7 new M3 unit tests in `translation-policy.spec.ts` and `tinylid-and-translator.spec.ts`).
- Verified BCP-47 normalization, TinyLID code mapping, bilingual `.srt`/`.vtt`/`.md` exports, TinyLID WASM linear-memory leak freedom (`allocations.size === 0`), silence/error handling, auto-detect PCM replay, Chrome `Translator` availability/download/cache/destroy lifecycle, and graceful degradation when `Translator` is absent or unavailable.

## 5e. Summary & Requirements Traceability Matrix

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | Domain contracts (`'auto'`, `translateTo`, `TranslationState`, bilingual cue/payload) & pure `translation-policy.ts` | `tinyasr.types.ts`, `translation-policy.ts`, `TC-01`, `TC-02` | Pass | Normalizes `zh-Hans` → `zh`, skips identical pairs, zero Chrome/React imports |
| AC-2 | On-device `tinylid` WASM bridge, dual-CDN `tinylid.bin.gz` cache, auto-detect buffering + PCM replay | `asset-cache.ts`, `tinylid-wasm.bridge.ts`, `lid-audio-buffer.ts`, `TC-04`, `TC-05` | Pass | Reuses existing WASM + Silero VAD; verified 0 memory leaks & opening speech replay |
| AC-3 | Chrome Built-in `Translator` API (`globalThis.Translator`), gesture-safe download, LRU cache, graceful fallback | `translator.service.ts`, `live-translator.ts`, `offscreen.ts`, `TC-06`, `TC-07` | Pass | Runs live in `offscreen.ts`; Popup & Side Panel trigger pack download inside user click |
| AC-4 | Bilingual Shadow DOM overlay (`.ts-translated`), bilingual `CueCard`, one-click `"Tải gói dịch"`, bilingual exports | `content-overlay.ts`, `overlay-styles.ts`, `cue-card.tsx`, `sidepanel-app.tsx`, `subtitle-exporter.ts`, `TC-03` | Pass | High-contrast `#CCFBF1` overlay line, Side Panel bilingual cue, bilingual `.srt`/`.vtt`/`.md` |
| AC-5 | Strict shared UI primitives, zero React outside `src/ui/`, full test/lint/arch/build/hygiene pass | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, `TC-08` | Pass | 45 modules / 0 arch violations, 20/20 tests pass, 0 ESLint errors, 0 hygiene warnings |

### Lessons Learned

- Always inspect the actual WASM C header (`include/tinylid.h`) and binary exports (`WebAssembly.Module.exports`) rather than relying on secondary summaries: `tinylid_load(ptr, len)` takes 2 arguments (no error buffer), unlike `tinyasr_load`.
- Split `offscreen.ts` responsibilities early (`offscreen-audio.ts`, `offscreen-worker.ts`, `live-translator.ts`) so each module stays well under 350 lines and remains independently readable as milestones accumulate.
- Handle Chrome Built-in `Translator` downloads via a two-phase pattern: Popup/Side Panel calls `prepareTranslationPack()` inside a direct user click gesture when `'downloadable'`, while `offscreen.ts` runs live translation continuously once `'available'` (and reports `'needs_download'` when `Auto` discovers a new language mid-session).
