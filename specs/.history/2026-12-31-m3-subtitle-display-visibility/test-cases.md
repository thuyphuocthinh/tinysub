# Test Cases: m3 subtitle display visibility

| ID | Category | Scenario | Expected Result | AC |
|---|---|---|---|---|
| TC-V1 | Unit / Boundary | `resolveSubtitleDisplayMode` with `'both'`, `'original'`, `'translated'`, `'hidden'`, `undefined`, `'invalid'` | Accepts valid 4 modes; defaults safely to `'both'` for missing/legacy/invalid values | AC-1 |
| TC-V2 | Unit / Positive | `resolveEffectiveDisplayMode(mode, translateTo)` when `translateTo === 'off'` vs `'vi'` | Keeps `'hidden'` when off; maps `'both'`/`'translated'` to `'original'` when off; preserves all 4 modes when translating | AC-1, AC-4 |
| TC-V3 | Unit / Positive | `resolveOverlayVisibility('both', ...)` and `resolveOverlayVisibility('original', ...)` | `'both'` shows available original/translated lines; `'original'` hides translated line and hides box if no original text | AC-4 |
| TC-V4 | Unit / Positive | `resolveOverlayVisibility('translated', ...)` with/without translation | Sets `translatedPrimary: true`, `showOriginal: false`; hides box cleanly when `hasTranslated === false` so no blank pill or leaked original line appears | AC-4 |
| TC-V5 | Unit / Negative | `resolveOverlayVisibility('hidden', true, true)` | Returns `hideBox: true`, `showOriginal: false`, `showTranslated: false` regardless of incoming subtitle content | AC-4 |
| TC-V6 | Manual / UI States | Live switch across `Cả hai` / `Chỉ gốc` / `Chỉ dịch` / `Ẩn` from Popup or Side Panel while video plays/pauses | Overlay updates immediately without waiting for new audio; `Chỉ dịch` renders crisp primary white translation; `Ẩn` hides overlay while Side Panel still records and displays full transcript; `translateTo: 'off'` collapses control cleanly to `Hiện | Ẩn` | AC-4, AC-5 |
