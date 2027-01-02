# TinySub

**100% On-Device AI Live Subtitles, Bilingual Video Companion & Offline File-to-SRT Studio** for Chrome / Edge (Manifest V3), powered by [`tinyasr`](https://github.com/dkaraush/tinyasr) WebAssembly and Chrome Built-in AI.

> **Private by design:** Zero backend servers, zero API keys, zero audio uploads. Speech recognition, language identification, and translation run entirely on your machine.

---

## Features

### 1. Live Tab Subtitles
- Captures audio from any active browser tab (`chrome.tabCapture` + MV3 Offscreen Document) with near-zero UI overhead.
- Renders a **Shadow DOM subtitle overlay** anchored directly to the active `<video>` element (including Fullscreen mode) with drag-to-reposition and one-click reset.
- Supports **3 visual backdrops** (`Glass`, `Solid`, `Outline`), **4 font sizes** (`16px`–`28px`), and independent **Original / Translation visibility toggles** (`Both`, `Original only`, `Translation only`, `Hidden`).

### 2. Side Panel Transcript, Click-to-Seek & Bookmarks
- Live searchable transcript history in the Chrome Side Panel, kept on this device across browser restarts (`chrome.storage.local`; incognito sessions are never saved).
- **Click-to-Replay:** Press the time on any line to hear just that line again. Press play, or **Continue from**, to go back to where you were. A passage you hear again, by replaying a line or by dragging the video back, is never recorded twice.
- **Stop & Continue:** Stop subtitles or pick them up again from the Live tab, without opening the Popup.
- **On/Off Shortcut (`Alt+Shift+S`):** Turn subtitles on or off without opening the Popup; change the key in Chrome's shortcut settings.
- **Quick Bookmarks (`Alt+B`):** Save the line you are watching, even while it is still being spoken, with non-intrusive Shadow DOM toast confirmations and a dedicated `Saved` filter tab.
- **Speaking Practice:** Press **Practice** on a line, record yourself saying it, then play the line or your own voice whenever you like, at `0.75x` or normal speed, line by line or part by part. Nothing plays by itself, and the video returns to where you were when you exit. The microphone is on only from Record to Stop; only the latest take is kept, in memory, never saved or sent.
- **Word Lookup (English → Vietnamese):** Press a word in an English line to see what it means in that sentence, plus its entries from a dictionary that ships with the extension. Works offline once Chrome's translation pack is downloaded; no word ever leaves the device.
- **Word Lookup (Japanese → Vietnamese):** Press any part of a Japanese word, even a conjugated verb, to see its dictionary form, its reading in kana, a Vietnamese meaning chosen to fit the sentence, and the English dictionary meaning to check it against.
- **Saved Words:** Save a word with the line it came from, review it under **Past sessions → Saved words** with meanings hidden or shown, and hear it in a voice installed on your computer, and download the list as a printable page, a `.CSV` for Excel, or a ready-made deck for Anki. Japanese words keep their reading; hearing them needs a Japanese voice installed on the computer. Up to 1,000 words, stored on this device only.
- **Study Sheet & Offline Exporters:** Download a printable page with the original and translation side by side, or export all or only saved lines to `.SRT`, `.VTT`, or `.MD` (Markdown).

### 3. On-Device Bilingual Subtitles & Auto Language Detection
- **TinyLID Auto-Detect (`Auto`):** Automatically identifies the spoken language from the first few seconds of speech and replays buffered audio so opening words are never lost.
- **Dual On-Device Translation Engines:**
  - **`AI` (Natural):** Uses Chrome Built-in `LanguageModel` (Gemini Nano) with isolated per-sentence cloned sessions for idiomatic, conversational subtitles.
  - **`Fast` (Light, default):** Uses Chrome Built-in `Translator` API with automatic **2-hop English pivot** (e.g. `JA → EN → VI`) whenever Chrome lacks a direct language pack.
- **Non-Blocking Startup:** Subtitles appear immediately while translation models warm up or download in the background.
- **Bilingual UI (`VI | EN`):** Instant Vietnamese / English interface switcher persisted in `chrome.storage.local`.

### 4. Offline File-to-SRT Studio
- Drag and drop local `.mp4`, `.webm`, `.mov`, `.mkv`, `.mp3`, `.m4a`, `.wav`, `.ogg`, `.flac`, or `.aac` files (up to 250 MB) directly in the Side Panel (`File → SRT` tab or Popup shortcut).
- Reads audio piece by piece on your device (16 kHz mono, files up to 4 hours) and transcribes in an isolated cancellable WASM Worker (`tinyasr_file_*`, multi-times real-time).
- Built-in audio/video preview player synced with active-cue highlighting, click-to-play timestamps, inline editing for both original and translated text, and a translation language you can change, or switch off, without re-transcribing the audio.
- Long sentences are split into lines of even length, preferably after a comma or a pause. The player stays in view and the list follows it.
- Your subtitles and edits are still there after you close the Side Panel; only text and the file name are kept, never the file.

---

## Supported Languages (11 + Auto)

| Code | Language | Code | Language |
| :--- | :--- | :--- | :--- |
| `auto` | Auto-detect (TinyLID) | `fr` | Français (French) |
| `vi` | Tiếng Việt (Vietnamese) | `de` | Deutsch (German) |
| `en` | English | `es` | Español (Spanish) |
| `ja` | 日本語 (Japanese) | `ru` | Русский (Russian) |
| `ko` | 한국어 (Korean) | `th` | ไทย (Thai) |
| `zh-Hans` | 中文 (Chinese) | `id` | Bahasa Indonesia |

> Runtime binaries (`tinyasr-relaxed.wasm` / `tinyasr.wasm`, `silero_vad.onnx.gz`, `tinylid.bin.gz`) and language models (`.tzf.gz`) are downloaded on demand on first use and cached locally via the browser Cache API (`tinysub-assets-v1`). No model binaries are stored in Git.

---

## Architecture Snapshot

TinySub enforces a strict unidirectional dependency law verified on every check by `dependency-cruiser`:

```mermaid
flowchart LR
  Domain["src/domain<br/>Pure TypeScript"] --> Engine["src/engine<br/>WASM, Audio & Translators"]
  Engine --> Extension["src/extension<br/>MV3 Background, Offscreen & Overlay"]
  Engine --> UI["src/ui<br/>React 19 + Tailwind CSS v4"]
```

- **Zero React outside `src/ui/`:** `background.js`, `offscreen.js`, `tinyasr-worker.js`, and the injected `content-overlay.js` (pure IIFE) carry zero UI framework overhead.
- **Full Technical Architecture:** See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Chrome MV3 process topology, sequence diagrams, WASM memory management, and dual-pass Vite build details.

---

## Quick Start

### Prerequisites
- **Node.js** `>= 20` and **pnpm** `>= 9`
- **Google Chrome** `>= 138` (or Chromium/Edge with Manifest V3 Side Panel & WebAssembly SIMD support)

### Build & Load Unpacked Extension

```bash
git clone git@github.com:thuyphuocthinh/tinysub.git
cd tinysub
pnpm install
pnpm dictionary:ja   # downloads the Japanese dictionary, not stored in Git
pnpm build
```

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right).
3. Click **Load unpacked** and select the generated `dist/` folder.
4. Pin **TinySub** to your browser toolbar, open any video tab (e.g. YouTube), and click **Start live subtitles** — or click **File → SRT** to transcribe local audio/video offline.

### Optional: Enabling Chrome Built-in AI (`AI` Mode)
- Chrome's `Translator` API (`Fast` mode) downloads compact language packs on click when needed.
- For natural **`AI` (Gemini Nano)** subtitle translation, Chrome downloads the on-device Gemini Nano model automatically once enabled (requires Chrome 138+ with Built-in AI Prompt API available). If unavailable, TinySub automatically falls back to `Translator`.

---

## Development & Quality Gates

| Command | Purpose |
| :--- | :--- |
| `pnpm arch` | Enforce unidirectional layer rules & zero circular dependencies (`dependency-cruiser`) |
| `pnpm typecheck` | Strict TypeScript type-checking (`tsc --noEmit`) |
| `pnpm lint` | ESLint checks (zero `any`, zero `@ts-ignore`, shared UI kit enforcement) |
| `pnpm test` | Run Vitest unit test suite (domain, WASM bridges, file mode, translators) |
| `pnpm bench` | Measure recognition, latency, timing and translation quality on fixed sentences ([details](bench/README.md)) |
| `pnpm build` | Dual-pass Vite 6 production build into `dist/` |
| `pnpm dictionary:ja` | Download the latest JMdict data and rebuild the Japanese dictionary. Run it before every release: the licence asks for up-to-date data |
| `pnpm icons` | Regenerate extension icon PNGs (`16`, `48`, `128`) |

---

## Project Layout

```text
├── public/                 # Manifest V3 config & static icons
├── scripts/                # Dual-pass Vite build script & icon generator
├── docs/                   # Architecture & engineering documentation
├── bench/                  # Quality benchmark (`pnpm bench`) & results per version
├── design-system/          # TinySub UI/UX design tokens & guidelines
├── specs/                  # Spec-Driven Development (SDD) specs & lessons
└── src/
    ├── domain/             # Pure TS types, cue builders, resampler, i18n, exporters
    ├── engine/             # TinyASR/TinyLID WASM bridges, Worker, audio decoder, translators
    ├── extension/          # MV3 background SW, offscreen capture, Shadow DOM overlay
    └── ui/                 # React 19 + Tailwind v4 Popup, Side Panel & Studio UI kit
```

---

## Credits

- Media files are read with [Mediabunny](https://mediabunny.dev) (MPL-2.0).
- Speech recognition & language identification powered by [`dkaraush/tinyasr`](https://github.com/dkaraush/tinyasr) (WebAssembly SIMD + Silero VAD + TinyLID).
- English–Vietnamese dictionary from [Vietnamese Wiktionary](https://vi.wiktionary.org), extracted with Wiktextract by [kaikki.org](https://kaikki.org/viwiktionary/), condensed for this extension and shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- This extension uses the [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) Japanese–English dictionary file. It is the property of the [Electronic Dictionary Research and Development Group](https://www.edrdg.org/), and is used in conformance with the Group's [licence](https://www.edrdg.org/edrdg/licence.html) (CC BY-SA 4.0). JSON edition by [jmdict-simplified](https://github.com/scriptin/jmdict-simplified), condensed for this extension.
- On-device translation powered by Chrome Built-in AI (`LanguageModel` & `Translator` APIs).
