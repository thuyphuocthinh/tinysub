# Plan: m3 translation mode and fast start

## Approach

1. **Non-blocking startup in `offscreen.ts`**:
   - Decouple TinyASR capture start from `translator.configure(...)` in both `startFixedLanguageMode` and `handleDetectedLanguage`.
   - Start audio capture and emit `OFFSCREEN_STATUS` (`status: 'listening'`, `translationState: translateTo === 'off' ? 'off' : 'downloading'`) immediately after the TinyASR language pack is ready.
   - Launch `configureTranslatorInBackground(tabId, lang, signal)` concurrently; once ready, emit updated `OFFSCREEN_STATUS` (`translationState`, `translationEngine`) and trigger immediate translation of the current `committedLine`.
2. **Stale-session cancellation (`configSeq`)**:
   - Add monotonic sequence guards in `GeminiNanoTranslator` and `OnDeviceTranslatorService` so if the user clicks Stop or switches `'ai' -> 'fast'` while `LanguageModel.create()` is still warming up, the late-resolving session is destroyed immediately instead of leaking RAM/VRAM or overriding the active engine.
3. **Explicit `TranslationMode` (`'fast' | 'ai'`)**:
   - Extend `TinySubSettings`, `TabSessionSnapshot`, and `RuntimeMessage` with `translationMode` (default `'ai'`).
   - In `'fast'` mode, bypass `LanguageModel` completely across `prepareTranslationPack`, `inspectTranslationState`, and `OnDeviceTranslatorService.configure` (zero Gemini Nano warm-up, zero VRAM footprint).
   - Expose a clean two-option `<SegmentedGroup>` (`Nhanh & Nhẹ` | `Tự nhiên (AI)` / `Fast & Light` | `Natural (AI)`) in Popup strictly when `translateTo !== 'off'`, supporting live mid-session switching.
4. **Hygiene & Line-Limit Maintenance**:
   - Move `loadSavedSettings` / `saveSavedSettings` from `background.ts` (currently 346 lines) into `tab-bridge.ts` so every module remains comfortably under the 350-line hygiene limit while preserving strict `dependency-cruiser` boundaries.

## New files

None — all changes integrate cleanly into existing domain, engine, extension, and UI modules.

## Modified files

- `src/domain/tinyasr.types.ts`: Add `TranslationMode = 'ai' | 'fast'`, `translationMode` field in `TinySubSettings`, `TabSessionSnapshot`, `RuntimeMessage`, and `DEFAULT_SETTINGS`.
- `src/domain/translation-policy.ts`: Add `resolveTranslationMode(value: unknown): TranslationMode`.
- `src/domain/i18n.ts`: Add localized labels for translation mode (`vi` and `en`).
- `src/engine/gemini-nano-translator.ts`: Add `configSeq` guard so late `create()` sessions are destroyed if `dispose()` or a newer `configure()` ran in the meantime.
- `src/engine/translator.service.ts`: Accept `mode: TranslationMode = 'ai'` in `prepareTranslationPack`, `inspectTranslationState`, and `OnDeviceTranslatorService.configure`; add `configSeq` guard and skip `LanguageModel` completely in `'fast'` mode.
- `src/extension/live-translator.ts`: Forward `mode: TranslationMode` and guard stale `configure()` resolutions with `generation`.
- `src/extension/tab-bridge.ts`: Host `loadSavedSettings` / `saveSavedSettings` and forward `translationMode` in `pushTranslationTargetToOffscreen`.
- `src/extension/offscreen.ts`: Decouple TinyASR startup from translator warm-up (`configureTranslatorInBackground`) and wire `translationMode` on start and live switch.
- `src/extension/background.ts`: Track `currentTranslationMode`, pass `translationMode` to Offscreen, and delegate settings storage to `tab-bridge.ts`.
- `src/ui/popup/use-popup-session.ts`: Read/persist `translationMode`, pass `translationMode` to `prepareTranslationPack` and `START_TAB_SUBTITLES`, trigger preparation when switching to `'ai'` mid-session.
- `src/ui/popup/popup-app.tsx`: Render `<SegmentedGroup>` for translation mode when `settings.translateTo !== 'off'`.
- `src/ui/sidepanel/use-sidepanel-transcript.ts`: Pass `snapshot.translationMode` to `prepareTranslationPack`.
- `src/domain/__tests__/translation-policy.spec.ts` & `src/engine/__tests__/tinylid-and-translator.spec.ts`: Add unit tests for `resolveTranslationMode`, `'fast'` mode skipping `LanguageModel`, and stale `configure()` / `dispose()` cancellation.

## Dependencies

None.

## Risks & Mitigations

- **Race condition when switching `'ai' → 'fast'` or clicking Stop during Gemini Nano warm-up**: Mitigated with monotonic `configSeq` in `GeminiNanoTranslator`, `OnDeviceTranslatorService`, and `generation` in `LiveSubtitleTranslator`, destroying late-resolving sessions immediately.
- **Line-limit creep in `background.ts`**: Mitigated by moving `loadSavedSettings`/`saveSavedSettings` to `tab-bridge.ts` and verifying `npx speckit-ai hygiene` (0 warnings).
