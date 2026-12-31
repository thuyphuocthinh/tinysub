# Test Cases: m3-i18n-and-sentence-translation

| TC ID | AC | Category | Scenario | Expected Result |
|---|---|---|---|---|
| TC-01 | AC-1 | Positive | `detectDefaultLocale` & `resolveLocale` given `'vi-VN'`, `'en-US'`, `'ja-JP'`, and invalid values | Returns `'vi'` for Vietnamese tags, `'en'` for non-Vietnamese tags, preserves explicit `'vi'`/`'en'` |
| TC-02 | AC-1, AC-5 | Positive | `getMessages('vi')` and `getMessages('en')` return complete localized dictionaries across Popup, Side Panel, and Overlay | Distinct localized labels, toast builders, and aria-labels for both locales |
| TC-03 | AC-3 | Boundary | `buildOverlayTranslationSource(committedLine, liveLine)` with empty committed, 1-word live tail, and ≥ 2-word live phrase | Skips 1-word unstable tails; preserves full committed sentence + ≥ 2-word live phrases |
| TC-04 | AC-3, AC-4, AC-5 | Gate | `pnpm arch`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `npx speckit-ai hygiene` | 0 arch violations, 0 ESLint errors (0 raw `<button>`/`<input>`/`<select>` outside `src/ui/components/**`), 0 hygiene warnings |
