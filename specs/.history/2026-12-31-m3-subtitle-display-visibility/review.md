# Review: m3 subtitle display visibility

> **Target Spec:** `specs/active/m3-subtitle-display-visibility/targets/m3-bilingual-and-autolang.md`
> **Feature Type:** Feature with API / business logic (5a Code + 5b Test + 5e Summary)

---

## 5a. Code Review

- **Clean Code & SOLID:**
  - `src/domain/tinyasr.types.ts` and `src/domain/translation-policy.ts` model `SubtitleDisplayMode` (`'both' | 'original' | 'translated' | 'hidden'`) and pure visibility resolution (`resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode`, `resolveOverlayVisibility`) with zero Chrome/React coupling.
  - `src/extension/overlay-dom.ts` cleanly separates Shadow DOM creation from `SubtitleOverlayController` in `src/extension/content-overlay.ts`, keeping every file under 350 lines and every function under 60 lines.
  - `SubtitleOverlayController` caches `lastPayload` / `lastStatus` so changing visibility re-renders immediately on the video even while paused; `'translated'` mode promotes `.ts-translated` to primary white styling (`data-translated-primary="true"`).
  - `src/ui/components/display-mode-control.tsx` provides one reusable `<SegmentedGroup>` wrapper shared across Popup and Side Panel (zero raw `<button>`, `<input>`, or `<select>` outside `src/ui/components/**`).
- **Automated Gate Results:**
  - `npx speckit-ai hygiene`: 0 warning(s).
  - `pnpm arch`: 50 modules, 0 violations.
  - `pnpm typecheck` & `pnpm lint`: 0 errors.
  - `pnpm build`: Pass 1 + Pass 2 zero-React IIFE (`dist/content-overlay.js`) built cleanly.

---

## 5b. Test Review

- **Positive, Boundary & Negative Coverage (`src/domain/__tests__/translation-policy.spec.ts`):**
  - `TC-V1`: `resolveSubtitleDisplayMode` accepts all 4 modes and defaults safely to `'both'` on legacy/invalid values.
  - `TC-V2`: `resolveEffectiveDisplayMode` preserves `'hidden'` when translation is off and maps `'both'`/`'translated'` to `'original'` without wiping stored preferences.
  - `TC-V3`..`TC-V5`: `resolveOverlayVisibility` verifies `'both'`, `'original'`, `'translated'` (both with translation and empty-translation hideBox guard), and `'hidden'`.
- **Result:** `pnpm test` — 5 test files, **26/26 tests passed**.

---

## 5e. Summary

### Requirements Traceability Matrix (RTM)

| AC ID | Requirement | Verification / Test | Status | Notes |
|---|---|---|---|---|
| AC-1 | `SubtitleDisplayMode` in `TinySubSettings` + pure visibility helpers + VI/EN i18n strings | `translation-policy.spec.ts` (`TC-V1`, `TC-V2`), `pnpm typecheck` | Pass | Backward-compatible default `'both'`. |
| AC-4 | Instant live overlay visibility across all 4 modes (including promoted white primary translation and non-disruptive hidden mode) + Side Panel cue filtering | `translation-policy.spec.ts` (`TC-V3`..`TC-V5`), `content-overlay.ts`, `cue-card.tsx` | Pass | Re-renders cached subtitle immediately on `OVERLAY_STYLE`. |
| AC-5 | Reusable `<DisplayModeControl>` (`<SegmentedGroup>`) in Popup & Side Panel, zero hygiene/lint/arch warnings | `npx speckit-ai hygiene`, `pnpm arch`, `pnpm lint`, `pnpm build` | Pass | Collapses cleanly to `Hiện \| Ẩn` when translation is Off. |

### Lessons Learned

- Caching `lastPayload` and `lastStatus` inside `SubtitleOverlayController` enables instant live visual updates when toggling subtitle visibility modes (`Cả hai` / `Chỉ gốc` / `Chỉ dịch` / `Ẩn`) even while a video is paused or between spoken sentences.
- Separating stored `displayMode` from `resolveEffectiveDisplayMode(displayMode, translateTo)` ensures turning translation temporarily off never loses the user's preferred bilingual visibility mode when translation is turned back on.
