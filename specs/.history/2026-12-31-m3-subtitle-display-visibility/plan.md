# Plan: m3 subtitle display visibility

## Approach

1. **Pure visibility state machine in `src/domain/`**:
   - Define `SubtitleDisplayMode = 'both' | 'original' | 'translated' | 'hidden'` (default `'both'`) in `tinyasr.types.ts`.
   - Implement `resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode(displayMode, translateTo)`, and `resolveOverlayVisibility(displayMode, hasOriginal, hasTranslated)` in `translation-policy.ts`.
   - Keep `resolveEffectiveDisplayMode` non-destructive: when `translateTo === 'off'`, `'hidden'` stays `'hidden'` and all other modes resolve to `'original'` for rendering without wiping the user's saved preference.
2. **Instant live overlay switching in `src/extension/`**:
   - Extract Shadow DOM creation and reset-button construction into `src/extension/overlay-dom.ts` so `content-overlay.ts` remains cleanly under 350 lines.
   - Cache `lastPayload`, `lastStatus`, and `active` inside `SubtitleOverlayController` so `OVERLAY_STYLE` updates (`displayMode`, `backdrop`, `fontSizePx`, `locale`) re-render the visible subtitle box immediately without waiting for new speech.
   - Add `.ts-box[data-translated-primary='true'] .ts-translated` in `overlay-styles.ts` so `'translated'`-only mode renders the translated line at crisp full primary size (`1em`, `#f8fafc`, `margin-top: 0`).
   - Forward `displayMode` in `tab-bridge.ts` (`loadSavedSettings` + `syncOverlayStyle`).
3. **Synchronized Popup + Side Panel controls in `src/ui/`**:
   - Add `whitespace-nowrap px-1.5` in `SegmentedGroup` so 4-item groups (`Cả hai | Chỉ gốc | Chỉ dịch | Ẩn` / `Both | Original | Trans. | Hide`) stay crisp on a single line at 320–340px width.
   - Render `<SegmentedGroup>` **Hiển thị phụ đề** in both Popup (`popup-app.tsx`) and Side Panel (`sidepanel-app.tsx`, extracting `SidePanelHeader` / filters cleanly if needed to stay `<= 350` lines), synced bidirectionally via `chrome.storage.local` + `UPDATE_SETTINGS`.
   - Update `CueCard` and `LivePreviewBubble` so `'original'` hides translated lines, `'translated'` highlights translated lines (with muted original fallback if untranslated), and `'both'`/`'hidden'` keep full bilingual history readable in Side Panel.

## New files

- `src/extension/overlay-dom.ts`: Pure Shadow DOM mounting factory and reset-position button builder extracted from `content-overlay.ts`.

## Modified files

- `src/domain/tinyasr.types.ts`: Add `SubtitleDisplayMode`, `displayMode` in `TinySubSettings`, `DEFAULT_SETTINGS`, and `OVERLAY_STYLE`.
- `src/domain/translation-policy.ts`: Add `resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode`, and `resolveOverlayVisibility`.
- `src/domain/i18n.ts`: Add VI/EN labels for subtitle visibility options.
- `src/extension/overlay-styles.ts`: Add primary styling for `.ts-translated` in `'translated'`-only mode.
- `src/extension/content-overlay.ts`: Apply `resolveOverlayVisibility`, instant re-render on style/display changes, and use `overlay-dom.ts`.
- `src/extension/tab-bridge.ts`: Persist/load `displayMode` and include effective `displayMode` in `syncOverlayStyle`.
- `src/ui/components/segmented-group.tsx`: Prevent label wrapping on 4-segment controls.
- `src/ui/popup/use-popup-session.ts` & `src/ui/popup/popup-app.tsx`: Load/save `displayMode` and render `<SegmentedGroup>` visibility control.
- `src/ui/sidepanel/use-sidepanel-transcript.ts`, `src/ui/sidepanel/cue-card.tsx`, `src/ui/sidepanel/sidepanel-app.tsx`: Sync `displayMode` live, expose quick toggle, and apply display rules to `CueCard` and `LivePreviewBubble`.
- `src/domain/__tests__/translation-policy.spec.ts`: Unit tests for `resolveSubtitleDisplayMode`, `resolveEffectiveDisplayMode`, and `resolveOverlayVisibility`.

## Dependencies

None.

## Risks & Mitigations

- **Empty dark overlay pill in `'translated'` mode before first translation finishes**: Mitigated by `resolveOverlayVisibility` setting `hideBox: !hasTranslated` so the box stays neatly hidden until translated text arrives.
- **File size limit in `content-overlay.ts` and `sidepanel-app.tsx`**: Mitigated by extracting `overlay-dom.ts` and keeping Side Panel helper components clean and compact (`<= 350` lines/file, `<= 60` lines/function).
