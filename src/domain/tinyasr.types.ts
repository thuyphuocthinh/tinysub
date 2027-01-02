import type { DownloadRatio } from './download-progress';
import type { LinePart } from './line-part';
import type { SessionErrorCode } from './session-error';

export type TinyAsrLanguageCode =
  | 'vi'
  | 'en'
  | 'ja'
  | 'ko'
  | 'zh-Hans'
  | 'fr'
  | 'de'
  | 'es'
  | 'ru'
  | 'th'
  | 'id';

export type TinyAsrInputLanguage = 'auto' | TinyAsrLanguageCode;

export type TranslationTargetLanguage = 'off' | TinyAsrLanguageCode;

export type TranslationMode = 'ai' | 'fast';

export type SubtitleDisplayMode = 'both' | 'original' | 'translated' | 'hidden';

export type TranslationState =
  | 'off'
  | 'ready'
  | 'downloading'
  | 'needs_download'
  | 'unavailable';

export type TranslationEngine = 'nano' | 'translator' | 'none';

export type AppLocale = 'vi' | 'en';

export type SidePanelWorkspace = 'live' | 'history' | 'studio';

export type SubtitleBackdropStyle = 'glass' | 'solid' | 'outline';

export interface LanguageModelPack {
  readonly code: TinyAsrLanguageCode;
  readonly badge: string;
  readonly label: string;
  readonly file: string;
  readonly urls: readonly string[];
}

export interface TinyAsrWord {
  readonly text: string;
  readonly start?: number;
  readonly end?: number;
  readonly join?: boolean;
  /** Giờ thật (ms) lúc nói xong từ này; chỉ có ở phụ đề trực tiếp. */
  readonly spokenEndAt?: number;
}

export type TinyAsrStreamEvent =
  | { readonly type: 'commit'; readonly words: readonly TinyAsrWord[] }
  | { readonly type: 'replace'; readonly words: readonly TinyAsrWord[] }
  | {
      readonly type: 'partial';
      readonly open: readonly TinyAsrWord[];
      readonly tail: readonly TinyAsrWord[];
    };

/** `detecting`: đã nghe được âm thanh nhưng chưa đủ tiếng nói để nhận ra ngôn ngữ (chế độ Auto). */
export type SubtitleSessionStatus = 'idle' | 'loading' | 'detecting' | 'listening' | 'error';

export interface SubtitleDisplayPayload {
  readonly committedLine: string;
  readonly liveLine: string;
  readonly translatedLine?: string;
  /** Phần lời gốc đã sinh ra `translatedLine`. */
  readonly translatedFrom?: string;
}

export interface CommittedSpeechChunk {
  readonly text: string;
  /** Giờ thật (ms) lúc câu bắt đầu và kết thúc, không phải lúc nhận diện xong. */
  readonly startAt: number;
  readonly endAt: number;
  readonly parts?: readonly LinePart[];
}

export interface TranscriptCue {
  readonly id: string;
  readonly text: string;
  readonly translatedText?: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly seekable: boolean;
  readonly bookmarked: boolean;
  readonly createdAt: number;
  readonly parts?: readonly LinePart[];
}

export interface SessionTranscriptRecord {
  readonly id: string;
  readonly tabId: number | null;
  readonly lang: TinyAsrInputLanguage;
  readonly title: string;
  /** Định danh video để ghi tiếp khi mở lại; null khi không đọc được địa chỉ trang. */
  readonly videoKey: string | null;
  readonly startedAt: number;
  /** Phiên của cửa sổ ẩn danh: không bao giờ ghi xuống ổ đĩa. */
  readonly isPrivate: boolean;
  readonly cues: readonly TranscriptCue[];
}

export interface TinySubSettings {
  readonly locale: AppLocale;
  readonly lang: TinyAsrInputLanguage;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly displayMode: SubtitleDisplayMode;
  readonly fontSizePx: number;
  readonly backdrop: SubtitleBackdropStyle;
}

export interface DownloadProgress { readonly ratio: DownloadRatio }

/** `source` null: chưa biết video nói tiếng gì, chỉ tải sẵn gói hay dùng nhất. */
export interface PackRequest {
  readonly source: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
}

export interface TabSessionSnapshot {
  readonly tabId: number | null;
  readonly tabTitle: string;
  readonly status: SubtitleSessionStatus;
  readonly lang: TinyAsrInputLanguage;
  readonly detectedLang: TinyAsrLanguageCode | null;
  readonly translateTo: TranslationTargetLanguage;
  readonly translationMode: TranslationMode;
  readonly translationState: TranslationState;
  readonly translationEngine: TranslationEngine;
  readonly errorCode: SessionErrorCode | null;
  /** Khác null khi đang tải gói từ mạng (lần đầu dùng). */
  readonly download: DownloadProgress | null;
}

export type WorkerCommand =
  | { readonly type: 'init'; readonly wasm: ArrayBuffer; readonly vad: ArrayBuffer }
  | { readonly type: 'lid_model'; readonly buffer: ArrayBuffer }
  | { readonly type: 'detect_start'; readonly inputSampleRate: number; readonly candidates: string }
  | { readonly type: 'detect_file_lang'; readonly samples: Float32Array; readonly candidates: string }
  | { readonly type: 'model'; readonly file: string; readonly buffer: ArrayBuffer }
  | {
      readonly type: 'start';
      readonly file: string;
      readonly lang: TinyAsrLanguageCode;
      readonly inputSampleRate: number;
      readonly replayBuffered?: boolean;
    }
  | {
      readonly type: 'transcribe_file';
      readonly file: string;
      readonly lang: TinyAsrLanguageCode;
      readonly samples: Float32Array;
    }
  | { readonly type: 'audio'; readonly samples: Float32Array; readonly capturedAt: number }
  | { readonly type: 'stop' };

export type WorkerEvent =
  | { readonly type: 'ready' }
  | { readonly type: 'lid_loaded' }
  | {
      readonly type: 'detected_lang';
      readonly lang: TinyAsrLanguageCode;
      readonly confidence: number;
    }
  | { readonly type: 'loaded'; readonly file: string }
  | { readonly type: 'started'; readonly file: string; readonly lang: TinyAsrLanguageCode }
  | { readonly type: 'events'; readonly events: readonly TinyAsrStreamEvent[] }
  | {
      readonly type: 'file_words';
      readonly words: readonly TinyAsrWord[];
      readonly progress: number;
      readonly positionSec: number;
    }
  | {
      readonly type: 'file_done';
      readonly lang: TinyAsrLanguageCode;
      readonly durationSec: number;
      readonly elapsedSec: number;
    }
  | { readonly type: 'stopped' }
  | { readonly type: 'error'; readonly message: string };

export type RuntimeMessage =
  | { readonly target: 'background'; readonly type: 'GET_STATUS' }
  | {
      readonly target: 'background';
      readonly type: 'START_TAB_SUBTITLES';
      readonly tabId: number;
      readonly lang: TinyAsrInputLanguage;
      readonly translateTo?: TranslationTargetLanguage;
      readonly translationMode?: TranslationMode;
      readonly title?: string;
    }
  | { readonly target: 'background'; readonly type: 'STOP_TAB_SUBTITLES' }
  | { readonly target: 'background'; readonly type: 'UPDATE_SETTINGS'; readonly settings: TinySubSettings }
  | { readonly target: 'background'; readonly type: 'SET_SESSION_LANGUAGE'; readonly lang: TinyAsrInputLanguage }
  | { readonly target: 'background'; readonly type: 'RETRY_TRANSLATION' }
  | { readonly target: 'background'; readonly type: 'SEEK_TAB_VIDEO'; readonly tabId: number; readonly seconds: number }
  | { readonly target: 'background'; readonly type: 'FIND_BLOCKED_PLAYER'; readonly tabId: number }
  | { readonly target: 'background'; readonly type: 'FIND_PLAYER_FRAME'; readonly tabId: number }
  | { readonly target: 'background'; readonly type: 'TOGGLE_CUE_BOOKMARK'; readonly cueId: string }
  | { readonly target: 'background'; readonly type: 'CLEAR_TRANSCRIPT' }
  | { readonly target: 'background'; readonly type: 'DELETE_PAST_SESSION'; readonly sessionId: string }
  | { readonly target: 'background'; readonly type: 'RESTORE_TRANSCRIPT' }
  | { readonly target: 'background'; readonly type: 'CLEAR_ALL_TRANSCRIPTS' }
  | {
      readonly target: 'offscreen';
      readonly type: 'OFFSCREEN_START';
      readonly tabId: number;
      readonly streamId: string;
      readonly lang: TinyAsrInputLanguage;
      readonly translateTo: TranslationTargetLanguage;
      readonly translationMode: TranslationMode;
    }
  | {
      readonly target: 'offscreen';
      readonly type: 'OFFSCREEN_SET_TRANSLATION';
      readonly translateTo: TranslationTargetLanguage;
      readonly translationMode: TranslationMode;
    }
  | { readonly target: 'offscreen'; readonly type: 'OFFSCREEN_TRANSLATE_TEXT'; readonly text: string }
  | ({ readonly target: 'offscreen'; readonly type: 'OFFSCREEN_PREPARE_PACK' } & PackRequest)
  | { readonly target: 'background'; readonly type: 'OPEN_OFFSCREEN' }
  | { readonly target: 'offscreen'; readonly type: 'OFFSCREEN_SET_LANGUAGE'; readonly lang: TinyAsrInputLanguage }
  | { readonly target: 'offscreen'; readonly type: 'OFFSCREEN_STOP' }
  | {
      readonly target: 'background';
      readonly type: 'OFFSCREEN_STATUS';
      readonly tabId: number;
      readonly status: SubtitleSessionStatus;
      readonly detectedLang?: TinyAsrLanguageCode | null;
      readonly translationState?: TranslationState;
      readonly translationEngine?: TranslationEngine;
      readonly errorCode?: SessionErrorCode | null;
      readonly download?: DownloadProgress | null;
    }
  | {
      readonly target: 'background';
      readonly type: 'OFFSCREEN_SUBTITLE';
      readonly tabId: number;
      readonly payload: SubtitleDisplayPayload;
      readonly committedChunks?: readonly CommittedSpeechChunk[];
    }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_UPDATE'; readonly payload: SubtitleDisplayPayload }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_STATUS'; readonly status: SubtitleSessionStatus }
  | {
      readonly target: 'overlay';
      readonly type: 'OVERLAY_STYLE';
      readonly fontSizePx: number;
      readonly backdrop: SubtitleBackdropStyle;
      readonly displayMode?: SubtitleDisplayMode;
      readonly locale?: AppLocale;
    }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_HIDE' }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_GET_VIDEO_TIMES'; readonly moments: readonly number[] }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_SEEK'; readonly seconds: number }
  | { readonly target: 'overlay'; readonly type: 'OVERLAY_TOAST'; readonly message: string; readonly durationMs?: number }
  | {
      readonly target: 'sidepanel';
      readonly type: 'SIDEPANEL_LIVE_PREVIEW';
      readonly tabId: number;
      readonly liveLine: string;
      readonly translatedLine?: string;
    };

const HF_MODELS_BASE = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models';
const GH_PAGES_BASE = 'https://dkaraush.github.io/tinyasr';

export const TINYASR_CACHE_NAME = 'tinysub-assets-v1';
export const TINYASR_TARGET_SAMPLE_RATE = 16_000;
export const SESSION_TRANSCRIPT_STORAGE_KEY = 'tinysub_session_transcript';
export const TRANSCRIPT_HISTORY_STORAGE_KEY = 'tinysub_transcript_history';
export const HISTORY_SAVE_FAILED_KEY = 'tinysub_history_save_failed';
export const SIDE_PANEL_WORKSPACE_KEY = 'tinysub_sidepanel_workspace';

export const DEFAULT_SETTINGS: TinySubSettings = {
  locale: 'vi',
  lang: 'auto',
  translateTo: 'off',
  translationMode: 'fast',
  displayMode: 'both',
  fontSizePx: 20,
  backdrop: 'glass',
};

export const EMPTY_SESSION_TRANSCRIPT: SessionTranscriptRecord = {
  id: '',
  tabId: null,
  lang: DEFAULT_SETTINGS.lang,
  title: '',
  videoKey: null,
  startedAt: 0,
  isPrivate: false,
  cues: [],
};

export const RUNTIME_ASSET_URLS = {
  wasmRelaxed: [`${GH_PAGES_BASE}/web/tinyasr-relaxed.wasm`],
  wasmStandard: [`${GH_PAGES_BASE}/web/tinyasr.wasm`],
  vad: [`${GH_PAGES_BASE}/models/silero_vad.onnx.gz`, `${HF_MODELS_BASE}/silero_vad.onnx.gz`],
  lid: [`${HF_MODELS_BASE}/tinylid.bin.gz`, `${GH_PAGES_BASE}/models/tinylid.bin.gz`],
} as const;

function modelUrls(file: string): readonly string[] {
  return [`${HF_MODELS_BASE}/${file}.gz`, `${GH_PAGES_BASE}/models/${file}.gz`];
}

const DEFAULT_LANGUAGE_PACK: LanguageModelPack = {
  code: 'en',
  badge: 'EN',
  label: 'English',
  file: 'en-ru-uk.tzf',
  urls: modelUrls('en-ru-uk.tzf'),
};

export const LANGUAGE_PACKS: readonly LanguageModelPack[] = [
  DEFAULT_LANGUAGE_PACK,
  { code: 'vi', badge: 'VI', label: 'Tiếng Việt', file: 'vi.tzf', urls: modelUrls('vi.tzf') },
  { code: 'ja', badge: 'JA', label: '日本語 (Japanese)', file: 'ja.tzf', urls: modelUrls('ja.tzf') },
  { code: 'ko', badge: 'KO', label: '한국어 (Korean)', file: 'ko.tzf', urls: modelUrls('ko.tzf') },
  { code: 'zh-Hans', badge: 'ZH', label: '中文 (Chinese)', file: 'zh.tzf', urls: modelUrls('zh.tzf') },
  { code: 'fr', badge: 'FR', label: 'Français', file: 'fr-de.tzf', urls: modelUrls('fr-de.tzf') },
  { code: 'de', badge: 'DE', label: 'Deutsch', file: 'fr-de.tzf', urls: modelUrls('fr-de.tzf') },
  { code: 'es', badge: 'ES', label: 'Español', file: 'en-es-it-pt.tzf', urls: modelUrls('en-es-it-pt.tzf') },
  { code: 'ru', badge: 'RU', label: 'Русский', file: 'en-ru-uk.tzf', urls: modelUrls('en-ru-uk.tzf') },
  { code: 'th', badge: 'TH', label: 'ไทย (Thai)', file: 'th-lo.tzf', urls: modelUrls('th-lo.tzf') },
  { code: 'id', badge: 'ID', label: 'Bahasa Indonesia', file: 'id-ms.tzf', urls: modelUrls('id-ms.tzf') },
];

/** Phiên đang chiếm tab: đang tải, đang chờ tiếng nói hoặc đang nghe. */
export function isRunningStatus(status: SubtitleSessionStatus): boolean {
  return status === 'loading' || status === 'detecting' || status === 'listening';
}

export function getLanguagePack(code: TinyAsrLanguageCode): LanguageModelPack {
  return LANGUAGE_PACKS.find((item) => item.code === code) ?? DEFAULT_LANGUAGE_PACK;
}
