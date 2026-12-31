# Plan: m3-i18n-and-sentence-translation

## Approach

1. **Pure Domain i18n & Sentence-Context Translation (`src/domain/`):**
   - Add `AppLocale = 'vi' | 'en'` in `src/domain/tinyasr.types.ts` and `locale` in `TinySubSettings` + `OVERLAY_STYLE`, plus `OFFSCREEN_TRANSLATE_TEXT`.
   - Create `src/domain/i18n.ts` holding typed `vi` and `en` message tables + `detectDefaultLocale()` + `getMessages(locale)` so every layer (`domain`, `extension`, `ui`) shares one source of truth with zero extra dependencies.
   - Add `buildOverlayTranslationSource(committedLine, liveLine)` in `src/domain/translation-policy.ts` to prefer cohesive full sentences and skip 1-word unstable live tails.
2. **Cohesive Full-Sentence Re-Translation (`src/extension/`):**
   - Have `session-store.ts` `appendSessionCue` return `{ record, cue }` and add `updateSessionCueTranslation(cueId, translatedText)`.
   - In `background.ts`, after merging a committed chunk into the active cue, request `OFFSCREEN_TRANSLATE_TEXT` for the **complete merged sentence** (`cue.text`), then replace the cue's translation via `updateSessionCueTranslation` and push the natural full-sentence translation to the overlay.
   - Localize all background toasts/errors and overlay labels (`content-overlay.ts`) using `getMessages(locale)`.
3. **Instant `VI | EN` Locale Switcher Across Popup & Side Panel (`src/ui/`):**
   - Add a reusable `src/ui/components/locale-toggle.tsx` built on `<Button variant="ghost" size="sm">` (zero raw `<button>`!).
   - Wire `locale` into `StatusPill`, `SearchInput`, `PopupApp`, `SidePanelApp`, `CueCard`, and `ExportBar`, synced live via `chrome.storage.onChanged` (area `'local'`).
4. **Tests & Verification:**
   - Extend `src/domain/__tests__/translation-policy.spec.ts` to test `getMessages('vi' | 'en')`, `detectDefaultLocale`, and `buildOverlayTranslationSource`, then pass all gates (`arch`, `typecheck`, `lint`, `test`, `build`, `hygiene`, `speckit-ai done`).

## New Files

- `src/domain/i18n.ts` — Pure type-safe Vietnamese & English copy tables and locale detector.
- `src/ui/components/locale-toggle.tsx` — Compact `VI | EN` toggle built strictly on shared `<Button>`.

## Modified Files

- `src/domain/tinyasr.types.ts`, `src/domain/translation-policy.ts`
- `src/extension/session-store.ts`, `src/extension/offscreen.ts`, `src/extension/background.ts`, `src/extension/content-overlay.ts`
- `src/ui/components/status-pill.tsx`, `src/ui/components/search-input.tsx`
- `src/ui/popup/use-popup-session.ts`, `src/ui/popup/popup-app.tsx`
- `src/ui/sidepanel/use-sidepanel-transcript.ts`, `src/ui/sidepanel/cue-card.tsx`, `src/ui/sidepanel/export-bar.tsx`, `src/ui/sidepanel/sidepanel-app.tsx`
- `src/domain/__tests__/translation-policy.spec.ts`

## Dependencies

- None.

## Risks & Mitigations

- **Stale full-sentence translation arriving out of order when user speaks fast:** Pass `cue.id` + check text currency or translate cleanly in `offscreen.ts` (LRU cached + serialized in `session-store.ts`).
- **Locale out-of-sync between Popup, Side Panel, and Overlay:** Persist `locale` inside `tinysub_settings` (`chrome.storage.local`); Popup & Side Panel both listen to `chrome.storage.onChanged` (area `'local'`), and `background.ts` pushes `OVERLAY_STYLE` with `locale` immediately.
