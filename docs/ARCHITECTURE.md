# TinySub — System Architecture

This document describes the internal architecture, Chrome Manifest V3 runtime topology, data pipelines, WASM memory lifecycle, and automated architectural guardrails of **TinySub**.

---

## 1. Architectural Principles & Layer Law

TinySub follows a strict **unidirectional 4-layer architecture** enforced automatically by `pnpm arch` (`.dependency-cruiser.cjs`) and `pnpm lint` (`eslint.config.mjs`):

```mermaid
flowchart TD
  Domain["src/domain<br/>Pure TypeScript: types, policies, cue builders, exporters, i18n"]
  Engine["src/engine<br/>WASM bridges, Worker controller, audio decoder, on-device translators"]
  Extension["src/extension<br/>MV3 Background SW, Offscreen capture, Shadow DOM overlay"]
  UI["src/ui<br/>React 19 + Tailwind CSS v4 Popup, Side Panel & Studio"]

  Domain --> Engine
  Domain --> Extension
  Domain --> UI
  Engine --> Extension
  Engine --> UI
```

### Enforced Invariants
1. **Zero Circular Dependencies:** Disallowed across the entire codebase, including type-only imports (`no-circular`).
2. **Pure Domain Layer (`src/domain/`):** Zero imports from `engine/`, `extension/`, `ui/`, or browser UI frameworks. Fully unit-testable in Node/Vitest.
3. **Zero React Outside `src/ui/`:** `react`, `react-dom`, and `lucide-react` are forbidden inside `domain/`, `engine/`, and `extension/`, keeping the Service Worker, Offscreen Document, WASM Worker, and injected `content-overlay.js` lightweight.
4. **Process Boundary Isolation (`extension/` ↔ `ui/`):** `src/extension/` and `src/ui/` never import each other directly; they communicate exclusively via typed `chrome.runtime` messages (`RuntimeMessage` in `src/domain/tinyasr.types.ts`) and `chrome.storage` (`local` / `session`).
5. **Design-System Component Discipline:** ESLint (`eslint.config.mjs`) forbids raw `<button>`, `<input>`, and `<select>` outside `src/ui/components/**`, ensuring consistent accessibility, focus rings, pointer cursors, and dark/light theming across Popup and Side Panel.

---

## 2. Chrome Manifest V3 Runtime Topology

Chrome MV3 separates UI surfaces, privileged extension APIs, long-lived audio capture, CPU-heavy WASM inference, and web page DOM access into isolated execution contexts:

```mermaid
flowchart LR
  subgraph UIContexts["Extension UI Pages (React 19)"]
    Popup["Popup<br/>popup.html"]
    SidePanel["Side Panel: Live & Studio<br/>sidepanel.html"]
  end

  subgraph CoreContexts["Background & Audio Pipeline"]
    SW["Service Worker<br/>background.ts"]
    Offscreen["Offscreen Document<br/>offscreen.html"]
    LiveWorker["Live WASM Worker<br/>tinyasr-worker.js"]
  end

  subgraph StudioWorkerBox["Studio Batch Worker"]
    FileWorker["Isolated File WASM Worker<br/>tinyasr-worker.js"]
  end

  subgraph WebTab["Active Browser Tab"]
    Overlay["Content Overlay (IIFE + Shadow DOM)<br/>content-overlay.js"]
  end

  Popup <-->|"RuntimeMessage & storage.local"| SW
  SidePanel <-->|"RuntimeMessage & storage.session"| SW
  SW <-->|"tabCapture streamId & lifecycle"| Offscreen
  Offscreen <-->|"16 kHz PCM Transferables"| LiveWorker
  SW <-->|"chrome.tabs.sendMessage"| Overlay
  SidePanel <-->|"16 kHz PCM Transferables"| FileWorker
```

| Context | Entry File | Responsibilities |
| :--- | :--- | :--- |
| **Service Worker** | `src/extension/background.ts` | Single source of truth for active tab session state (`session-store.ts`), `chrome.tabCapture` stream ID issuance, Offscreen Document lifecycle, `Alt+B` / `Alt+Shift+S` command handling, and message routing between UI, Offscreen, and Content Overlay (`tab-bridge.ts`). |
| **Offscreen Document** | `src/extension/offscreen.ts` | Hosts Web Audio capture (`offscreen-audio.ts`), streams 16 kHz mono PCM to the dedicated live Worker (`offscreen-worker.ts`), and coordinates live subtitle translation (`live-translator.ts`). Necessary in MV3 because Service Workers lack Web Audio / MediaStream access. |
| **Dedicated WASM Worker** | `src/engine/tinyasr.worker.ts` | Runs `TinyAsrWorkerController` (`tinyasr-worker.controller.ts`) executing `tinyasr` SIMD WebAssembly, Silero VAD, and `tinylid` off the main thread for both live streaming and batch file transcription. |
| **Content Overlay** | `src/extension/content-overlay.ts` | Zero-React IIFE injected dynamically via `chrome.scripting.executeScript`. Mounts an isolated Shadow DOM (`overlay-dom.ts`), tracks the active `<video>` rect & Fullscreen transitions (`overlay-media.ts`), handles dragging/seeking/toasts. |
| **Popup** | `src/ui/popup/popup-app.tsx` | Quick launcher: source/target language pickers, `Fast | AI` translation mode switch, Original/Translation visibility chips, collapsible subtitle appearance settings, and direct shortcuts to **Transcript** and **File → SRT** workspaces. |
| **Side Panel** | `src/ui/sidepanel/sidepanel-app.tsx` | Hosts two workspaces, live state synced via `chrome.storage.session` and transcript history kept in `chrome.storage.local` (never for incognito): **Live Transcript** (search, filter bookmarks, click-to-seek, export) and **File → SRT Studio** (offline media transcription, synced player, inline editing, live re-translation). |

---

## 3. Core Pipelines

### 3.1 Live Tab Subtitles + Auto-Detect + Bilingual Translation

```mermaid
sequenceDiagram
  participant User
  participant Popup
  participant BG as Background SW
  participant Off as Offscreen Doc
  participant W as WASM Worker
  participant Tab as Content Overlay

  User->>Popup: Click "Start live subtitles"
  Popup->>BG: START_SESSION (tabId, settings)
  BG->>Tab: Inject content-overlay.js + OVERLAY_STATUS("loading")
  BG->>Off: OFFSCREEN_START (streamId, lang, translateTo, mode)
  Off->>W: init(wasm, vad) -> ready

  alt lang === "auto"
    Off->>W: lid_model + detect_start
    Off->>W: Stream 16 kHz PCM (buffered in LidAudioBuffer)
    W-->>Off: detected_lang (e.g. "ja")
    Off->>BG: SESSION_LANG_DETECTED("ja")
    Off->>W: model(ja) + start(replayBuffered: true)
  else fixed lang
    Off->>W: model(lang) + start
  end

  Off-->>BG: Non-blocking start (TinyASR runs while translator warms up)
  loop Audio Frames
    Off->>W: audio(Float32Array 16 kHz)
    W-->>Off: events (partial / commit / replace)
    Off->>Off: TranscriptStore + single-flight LiveSubtitleTranslator
    Off->>BG: SUBTITLE_UPDATE & CUE_COMMITTED
    BG->>Tab: OVERLAY_UPDATE (committed, live, translated)
    BG->>BG: Update live cue in chrome.storage.session, save history to chrome.storage.local
  end
```

Key design choices:
- **Non-blocking startup:** TinyASR begins transcribing immediately while Gemini Nano / Chrome Translator initializes asynchronously in the background.
- **Audio replay on `Auto` detect:** `LidAudioBuffer` (`src/engine/lid-audio-buffer.ts`) retains opening PCM frames during TinyLID detection and replays them once the target language model loads, eliminating clipped opening sentences.
- **Single-flight coalesced translation:** `LiveSubtitleTranslator` (`src/extension/live-translator.ts`) avoids queueing stale partial sentences; if newer speech arrives while a translation is in flight, intermediate drafts are skipped cleanly.

### 3.2 On-Device Translation Strategy (`OnDeviceTranslatorService`)

Implemented in `src/engine/translator.service.ts`, `src/engine/gemini-nano-translator.ts`, and `src/engine/chrome-translator.adapter.ts`:

```mermaid
flowchart TD
  Start["configure(source, target, mode)"] --> CheckMode{"mode === 'ai'?"}

  CheckMode -- "Yes (AI)" --> Parallel["Init Gemini Nano (LanguageModel)<br/>+ Chrome Translator fallback"]
  Parallel --> NanoOK{"Nano ready?"}
  NanoOK -- Yes --> UseNano["Active: Gemini Nano<br/>(cloned session per cue, 8s timeout)"]
  NanoOK -- No --> FallbackFast["Fallback: Chrome Translator"]

  CheckMode -- "No (Fast)" --> Direct["Chrome Translator direct pair<br/>(e.g. en -> vi)"]
  Direct --> DirectOK{"Direct supported?"}
  DirectOK -- Yes --> UseDirect["Active: Direct NMT"]
  DirectOK -- No --> Pivot["2-hop English Pivot<br/>(e.g. ja -> en -> vi)"]
  Pivot --> PivotOK{"Both legs ready?"}
  PivotOK -- Yes --> UsePivot["Active: Pivot NMT"]
  PivotOK -- No --> NanoLast["Fallback: Gemini Nano if available"]
```

- **Race-free mode switching:** Every `configure()` call increments an internal `configSeq` counter. If the user toggles `Fast ↔ AI` or changes target language mid-initialization, any late-resolving session is immediately `.destroy()`ed so VRAM/memory never leaks.
- **Session isolation for Gemini Nano:** Each subtitle line clones a clean base system-prompt session (`base.clone()`), prompts with an `AbortController` timeout (`8s`), strips quotes/echoes, and destroys the clone in `finally`.
- **Language attestation:** `buildNanoLanguageOptions(target, source)` attests official Chrome Prompt API language codes (`de`, `en`, `es`, `fr`, `ja`) for both `expectedInputs` and `expectedOutputs`.

### 3.3 Offline File-to-SRT Studio (`M4`)

Implemented across `src/engine/audio-file-decoder.ts`, `src/engine/tinyasr-file.bridge.ts`, `src/engine/file-transcriber.client.ts`, `src/domain/file-cue-builder.ts`, and `src/ui/sidepanel/studio/`:

1. **Validation & Local Preview:** `validateStudioFile` checks supported audio/video formats and the `250 MB` safety cap (`file-cue-builder.ts`); an `ObjectURL` feeds the synced `<audio>` / `<video>` preview player and is revoked cleanly on change/unmount (`use-file-studio.ts`).
2. **Offline Audio Decoding:** `decodeAudioFileToPcm16k` decodes the file via `AudioContext.decodeAudioData`, downmixes/resamples to 16 kHz mono `Float32Array` via `OfflineAudioContext`, and closes the `AudioContext` in `finally`.
3. **Isolated Cancellable Worker:** `transcribeLocalMediaFile` spawns a dedicated `tinyasr-worker.js` instance (independent of any live tab session). Cancelling calls `AbortController.abort()` which immediately terminates the Worker.
4. **Auto-Detect on Local Files:** Copies an opening slice (up to 40s / `640_000` samples) and probes up to 4 × 10-second windows with `tinylid_detect` so intro music or silence does not misclassify speech, while preserving the full `pcm16k.buffer` for zero-copy transfer into `transcribe_file`.
5. **Streaming Batch Transcription:** `TinyAsrFileBridge` drives the verified C ABI (`tinyasr_file_new`, `tinyasr_file_push`, `tinyasr_file_next`, `tinyasr_file_finish`, `tinyasr_file_position`, `tinyasr_file_free`), feeding 5-second (`80_000`-sample) chunks and streaming timed words back to the UI incrementally.
6. **CJK-Aware Cue Segmentation:** `buildCuesFromTimedWords` splits on sentence endings, silence gaps (`> 1.2s`), max duration (`6.5s`), and script-aware character limits (`84` Latin / `50` CJK) with greedy clause packing and linear timestamp interpolation for long multi-sentence tokens.
7. **In-Place Re-Translation & Editing:** Users can switch `Fast | AI` directly on completed cues (`retranslateWithMode`) or download missing language packs (`downloadAndTranslateExisting`) without re-decoding or re-transcribing audio, edit original/translated text inline, and export `.SRT` / `.VTT` / `.MD`.

---

## 4. WASM Memory & Asset Cache Lifecycle

- **Shared Cache (`src/engine/asset-cache.ts`):** All runtime assets (`tinyasr-relaxed.wasm` with `WebAssembly.validate()` fallback to `tinyasr.wasm`, `silero_vad.onnx.gz`, `tinylid.bin.gz`, and `.tzf.gz` language packs) are fetched from CDN mirrors once, stored in the origin Cache API (`tinysub-assets-v1`), and decompressed on the fly via native `DecompressionStream('gzip')`.
- **Zero-Leak Linear Memory Discipline:** Every WASM allocation in `tinyasr-wasm.bridge.ts`, `tinyasr-file.bridge.ts`, and `tinylid-wasm.bridge.ts` pairs `alloc` with `dealloc` inside `try / finally` blocks. Unit tests in `src/engine/__tests__/` verify `allocations.size === 0` after every operation, including error paths.

---

## 5. Dual-Pass Build Pipeline (`scripts/build.mjs`)

Chrome's `chrome.scripting.executeScript` injects content scripts as classic scripts rather than ES modules. To keep modern ES bundling for extension pages while ensuring universal injection compatibility on every website, `scripts/build.mjs` runs two Vite 6 passes:

1. **Pass 1 (ES Modules):** Compiles `popup.html`, `sidepanel.html`, `offscreen.html`, `background.js`, and `tinyasr-worker.js` with React 19 + Tailwind CSS v4 and shared chunks.
2. **Pass 2 (Pure IIFE):** Compiles `src/extension/content-overlay.ts` into a standalone, zero-React `dist/content-overlay.js` bundle (`~24 KB` / `~8 KB` gzipped).

---

## 6. Directory Reference

```text
src/
├── domain/
│   ├── tinyasr.types.ts              # Shared types, language packs, RuntimeMessage protocol
│   ├── translation-policy.ts         # Language pair & display-mode visibility rules
│   ├── pcm-resampler.ts              # 16 kHz mono linear resampler
│   ├── transcript.store.ts           # Live stream event merger (commit/replace/partial)
│   ├── cue-builder.ts                # Live timestamped cue builder
│   ├── file-cue-builder.ts           # Batch timed-word -> subtitle cue builder & file validator
│   ├── subtitle-exporter.ts          # Offline .SRT, .VTT, and .MD generators
│   ├── study-sheet.ts                # Printable bilingual study page (no scripts, no network)
│   ├── screen-line.ts                # Matches the line on screen with the saved transcript (Alt+B)
│   ├── i18n.ts                       # VI/EN message catalog (Popup, Side Panel, Overlay)
│   └── i18n-studio.ts                # VI/EN message catalog (File-to-SRT Studio)
├── engine/
│   ├── asset-cache.ts                # Cache API storage + gzip decompression + SIMD probe
│   ├── tinyasr-wasm.bridge.ts        # Live streaming WASM C ABI bridge
│   ├── live-recognizer.ts            # Chains short sessions so long Japanese speech is not dropped
│   ├── tinyasr-file.bridge.ts        # Batch file-mode WASM C ABI bridge + 4x10s LID probe
│   ├── tinylid-wasm.bridge.ts        # TinyLID WASM bridge
│   ├── lid-audio-buffer.ts           # Opening-speech PCM ring buffer for Auto mode
│   ├── tinyasr-worker.controller.ts  # Worker command dispatcher (live + LID + file)
│   ├── tinyasr.worker.ts             # Web Worker bootstrap
│   ├── audio-file-decoder.ts         # Web Audio OfflineAudioContext 16 kHz file decoder
│   ├── file-transcriber.client.ts    # Isolated cancellable Studio worker client + batch translate
│   ├── gemini-nano-translator.ts     # Chrome LanguageModel (Gemini Nano) adapter
│   ├── chrome-translator.adapter.ts  # Chrome Translator direct + 2-hop EN-pivot adapter
│   └── translator.service.ts         # Unified OnDeviceTranslatorService with LRU cache
├── extension/
│   ├── background.ts                 # MV3 Service Worker coordinator
│   ├── session-store.ts              # Per-tab live state & session transcript storage
│   ├── tab-bridge.ts                 # Safe tab messaging & dynamic overlay injection
│   ├── offscreen.ts                  # Offscreen document lifecycle coordinator
│   ├── offscreen-audio.ts            # Tab MediaStream -> 16 kHz PCM capture
│   ├── offscreen-worker.ts           # Live Worker bridge inside Offscreen
│   ├── live-translator.ts            # Single-flight coalescing live subtitle translator
│   ├── content-overlay.ts            # Overlay controller (dragging, seeking, fullscreen sync)
│   ├── overlay-dom.ts                # Shadow DOM host & reset button builder
│   ├── overlay-media.ts              # Active <video>/<audio> rect & toast geometry solver
│   └── overlay-styles.ts             # Encapsulated Shadow DOM CSS
└── ui/
    ├── styles/tokens.css             # Tailwind v4 semantic light/dark design tokens
    ├── lib/cn.ts                     # clsx + tailwind-merge helper
    ├── components/                   # Shared accessible UI primitives (Button, Select, etc.)
    ├── popup/                        # Popup UI & session hook
    └── sidepanel/                    # Side Panel Live Transcript & Studio workspace
```
