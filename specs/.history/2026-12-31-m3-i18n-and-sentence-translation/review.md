# Review: m3-i18n-and-sentence-translation

## 5a. Code Review

- **Cohesive Full-Sentence Translation (Level 1):** Replaced fragmented chunk-by-chunk translation concatenation with post-merge full-sentence translation (`session-store.ts` `appendSessionCue` returning `{ record, cue }` → `tab-bridge.ts` `requestOffscreenTranslation` → `OFFSCREEN_TRANSLATE_TEXT` → `updateSessionCueTranslation` + overlay update). Added `buildOverlayTranslationSource` in `src/domain/translation-policy.ts` to skip unstable 1-word partial tails on live overlay updates.
- **Zero-Dependency Type-Safe `VI` / `EN` i18n:** Created `src/domain/i18n.ts` shared across Popup, Side Panel, Background, and Overlay with browser locale auto-detection (`detectDefaultLocale`) and persisted user preference (`TinySubSettings.locale`). Added reusable `src/ui/components/locale-toggle.tsx` built strictly on `<Button>` (0 raw `<button>`/`<input>`/`<select>` outside `src/ui/components/**`) synced instantaneously across Popup, Side Panel (`chrome.storage.onChanged`), and Overlay (`OVERLAY_STYLE`).
- **Architecture & Hygiene:** `pnpm arch` passed with 0 violations (47 modules), `pnpm typecheck` & `pnpm lint` passed with 0 errors, and `npx speckit-ai hygiene` passed with 0 errors and 0 warnings (all files ≤ 350 lines, all functions ≤ 60 lines).

## 5b. Test Review

- `specs/active/m3-i18n-and-sentence-translation/test-cases.md` covers `TC-01` → `TC-04`.
- `pnpm test` (`vitest run`): 5 test files / 22 tests passed (including new unit tests for `buildOverlayTranslationSource`, `detectDefaultLocale`, `resolveLocale`, and `getMessages('vi' | 'en')`).

## 5e. Summary & Requirements Traceability Matrix

| AC ID | Requirement | Verification / Test | Status (Pass/Fail) | Notes |
|---|---|---|---|---|
| AC-1 | `AppLocale` in `TinySubSettings`, pure `src/domain/i18n.ts`, and `buildOverlayTranslationSource` | `tinyasr.types.ts`, `i18n.ts`, `translation-policy.spec.ts` (`TC-01`, `TC-02`) | Pass | Pure TypeScript, auto-detects `vi` vs `en` |
| AC-2 | On-device `tinylid` WASM bridge & `Auto` language detection | `tinylid-and-translator.spec.ts` | Pass | Preserved & localized detected-language toast |
| AC-3 | Cohesive full-sentence re-translation (`OFFSCREEN_TRANSLATE_TEXT` → `setCueTranslation`) & smoothed overlay source | `session-store.ts`, `offscreen.ts`, `background.ts`, `TC-03` | Pass | Eliminates choppy fragment-concatenation translation |
| AC-4 | Bilingual overlay, Side Panel, and exporters localized cleanly | `content-overlay.ts`, `cue-card.tsx`, `export-bar.tsx`, `sidepanel-app.tsx` | Pass | Overlay toasts, status, and labels switch cleanly between VI and EN |
| AC-5 | Shared `LocaleToggle`, 0 raw controls outside `src/ui/components/**`, all gates green with 0 warnings | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene` (`TC-04`) | Pass | 22/22 tests, 0 ESLint errors, 0 hygiene warnings |

### Lessons Learned

- Translating full merged sentences after `mergeCommittedCue` (replacing partial translations via `setCueTranslation`) produces far more natural on-device NMT output than translating short 3–5 word ASR commit fragments and concatenating the results.
- Keeping a pure zero-dependency `src/domain/i18n.ts` dictionary lets Popup, Side Panel, Service Worker toasts, and the zero-React IIFE `content-overlay.js` stay 100% localized in lockstep without duplicating strings or bloating bundle sizes.
