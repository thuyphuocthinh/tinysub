# Proposal: m3-bilingual-and-autolang

> **Depends-on**: m2-sidepanel-seek-bookmarks
> **Affects**: m3-bilingual-and-autolang

## Problem

Users watching foreign-language videos want zero-cost on-device bilingual subtitles (original + Vietnamese/target language) and automatic spoken language detection without manually switching language packs.

## Rough Scope

- Integrate Chrome Built-in `Translator` API (`Translator.availability` + `Translator.create` triggered inside a user click gesture) to display a second translated line on both the Shadow DOM overlay and Side Panel.
- Extend `TinyAsrWasmBridge` with `tinylid_*` (~3.8 MB) for automatic spoken language identification across supported packs.
