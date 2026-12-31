# Tasks: m3-i18n-and-sentence-translation

## Phase 1: Pure Domain i18n & Sentence-Context Helper
- [x] Extend `src/domain/tinyasr.types.ts` (`AppLocale`, `locale` in `TinySubSettings` & `OVERLAY_STYLE`, `OFFSCREEN_TRANSLATE_TEXT`), create `src/domain/i18n.ts` (`vi` / `en`), and add `buildOverlayTranslationSource` to `src/domain/translation-policy.ts`. `[Phục vụ AC-1, AC-3]`

## Phase 2: Cohesive Full-Sentence Re-Translation & Localized Extension Layer
- [x] Update `src/extension/session-store.ts`, `offscreen.ts`, `background.ts`, and `content-overlay.ts` so committed merged cues are translated as complete sentences (`OFFSCREEN_TRANSLATE_TEXT` → `updateSessionCueTranslation`) and all toasts/errors/overlay strings follow `locale`. `[Phục vụ AC-3, AC-4]`

## Phase 3: Shared `LocaleToggle` & Localized Popup / Side Panel UI
- [x] Add `src/ui/components/locale-toggle.tsx`, localize `StatusPill` & `SearchInput`, and wire `locale` across Popup (`popup-app.tsx`, `use-popup-session.ts`) and Side Panel (`sidepanel-app.tsx`, `use-sidepanel-transcript.ts`, `cue-card.tsx`, `export-bar.tsx`) with zero raw `<button>`/`<input>`/`<select>`. `[Phục vụ AC-5]`

## Phase 4: Tests & Closure
- [x] Add `test-cases.md`, extend `src/domain/__tests__/translation-policy.spec.ts` for `i18n` & `buildOverlayTranslationSource`, run `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene`, write `review.md`, and close with `npx speckit-ai done`. `[Phục vụ AC-1, AC-3, AC-4, AC-5]`
