# Lessons: m3-bilingual-and-autolang

> Lessons learned from earlier work on this feature, added by `speckit-ai done`. Read them before changing the feature.

## 2026-12-31 · m3-bilingual-and-autolang

- Always inspect the actual WASM C header (`include/tinylid.h`) and binary exports (`WebAssembly.Module.exports`) rather than relying on secondary summaries: `tinylid_load(ptr, len)` takes 2 arguments (no error buffer), unlike `tinyasr_load`.
- Split `offscreen.ts` responsibilities early (`offscreen-audio.ts`, `offscreen-worker.ts`, `live-translator.ts`) so each module stays well under 350 lines and remains independently readable as milestones accumulate.
- Handle Chrome Built-in `Translator` downloads via a two-phase pattern: Popup/Side Panel calls `prepareTranslationPack()` inside a direct user click gesture when `'downloadable'`, while `offscreen.ts` runs live translation continuously once `'available'` (and reports `'needs_download'` when `Auto` discovers a new language mid-session).

## 2026-12-31 · m3-i18n-and-sentence-translation

- Translating full merged sentences after `mergeCommittedCue` (replacing partial translations via `setCueTranslation`) produces far more natural on-device NMT output than translating short 3–5 word ASR commit fragments and concatenating the results.
- Keeping a pure zero-dependency `src/domain/i18n.ts` dictionary lets Popup, Side Panel, Service Worker toasts, and the zero-React IIFE `content-overlay.js` stay 100% localized in lockstep without duplicating strings or bloating bundle sizes.
