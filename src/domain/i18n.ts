import {
  EN_HISTORY_MESSAGES,
  VI_HISTORY_MESSAGES,
  type HistoryMessages,
} from './i18n-history';
import {
  EN_PRACTICE_MESSAGES,
  VI_PRACTICE_MESSAGES,
  type PracticeMessages,
} from './i18n-practice';
import {
  EN_SESSION_MESSAGES,
  VI_SESSION_MESSAGES,
  type SessionMessages,
} from './i18n-session';
import { EN_SAVED_WORD_MESSAGES, VI_SAVED_WORD_MESSAGES, type SavedWordMessages } from './i18n-saved-words';
import {
  EN_STUDIO_MESSAGES,
  VI_STUDIO_MESSAGES,
  type StudioMessages,
} from './i18n-studio';
import { EN_WORD_MESSAGES, VI_WORD_MESSAGES, type WordMessages } from './i18n-words';
import type { AppLocale, SubtitleSessionStatus } from './tinyasr.types';

export interface AppMessages {
  readonly localeToggleLabel: string;
  readonly useDarkTheme: string;
  readonly useLightTheme: string;
  readonly status: Readonly<Record<SubtitleSessionStatus, string>>;
  readonly popup: {
    readonly settingsAriaLabel: string;
    readonly videoLangLabel: string;
    readonly autoLangLabel: string;
    readonly searchLangPlaceholder: string;
    readonly translateLabel: string;
    readonly translateOffLabel: string;
    readonly searchTargetPlaceholder: string;
    readonly translationModeLabel: string;
    readonly translationModeFast: string;
    readonly translationModeAi: string;
    readonly translationModeFastShort: string;
    readonly translationModeAiShort: string;
    readonly displayModeLabel: string;
    readonly displayModeBoth: string;
    readonly displayModeOriginal: string;
    readonly displayModeTranslated: string;
    readonly displayModeHidden: string;
    readonly displayModeShow: string;
    readonly displayToggleOriginal: string;
    readonly displayToggleTranslated: string;
    readonly displayToggleOriginalShort: string;
    readonly displayToggleTranslatedShort: string;
    readonly appearanceLabel: string;
    readonly noLangMatch: string;
    readonly fontSizeLabel: string;
    readonly fontSmall: string;
    readonly fontMedium: string;
    readonly fontLarge: string;
    readonly fontXLarge: string;
    readonly backdropLabel: string;
    readonly backdropGlass: string;
    readonly backdropSolid: string;
    readonly backdropOutline: string;
    readonly startButton: string;
    readonly stopButton: string;
    readonly openSidePanelButton: string;
    readonly openHistoryButton: string;
    readonly openStudioButton: string;
    readonly loadingCopy: string;
    readonly downloadPackFor: (langLabel: string) => string;
    readonly translationUnavailable: string;
  };
  readonly sidepanel: {
    readonly modeLive: string;
    readonly modeStudio: string;
    readonly clearTranscriptLabel: string;
    readonly searchPlaceholder: string;
    readonly clearSearchLabel: string;
    readonly filterLabel: string;
    readonly tabAll: (count: number) => string;
    readonly tabBookmarks: (count: number) => string;
    readonly emptySearchTitle: string;
    readonly emptySearchDesc: string;
    readonly emptyBookmarksTitle: string;
    readonly emptyBookmarksDesc: string;
    readonly emptyIdleTitle: string;
    readonly emptyIdleDesc: string;
    readonly emptyListeningTitle: string;
    readonly emptyListeningDesc: string;
    readonly dismissNoticeLabel: string;
    readonly latestButton: string;
    readonly seekTooltip: (time: string) => string;
    readonly nonSeekableTooltip: string;
    readonly addBookmarkLabel: string;
    readonly removeBookmarkLabel: string;
    readonly replayBlockedError: string;
    readonly shortcutPrefix: string;
    readonly shortcutSuffix: string;
    readonly cueCount: (count: number) => string;
  };
  readonly studio: StudioMessages;
  readonly history: HistoryMessages;
  readonly practice: PracticeMessages;
  readonly words: WordMessages;
  readonly savedWords: SavedWordMessages;
  readonly session: SessionMessages;
  readonly overlay: {
    readonly regionAriaLabel: string;
    readonly status: Readonly<Record<SubtitleSessionStatus, string>>;
    readonly resetPositionLabel: string;
    readonly bookmarkedToast: (line: string) => string;
    readonly alreadyBookmarkedToast: (line: string) => string;
    readonly noCueToBookmarkToast: string;
    readonly detectedLangToast: (langLabel: string) => string;
  };
}

const VI_MESSAGES: AppMessages = {
  localeToggleLabel: 'Chuyển sang tiếng Anh',
  useDarkTheme: 'Chuyển sang giao diện tối',
  useLightTheme: 'Chuyển sang giao diện sáng',
  status: {
    idle: 'Sẵn sàng',
    loading: 'Đang tải…',
    detecting: 'Chờ tiếng nói',
    listening: 'Đang nghe',
    error: 'Lỗi',
  },
  popup: {
    settingsAriaLabel: 'Cấu hình phụ đề',
    videoLangLabel: 'Ngôn ngữ trong video',
    autoLangLabel: 'Tự động nhận diện (Auto)',
    searchLangPlaceholder: 'Tìm ngôn ngữ…',
    translateLabel: 'Dịch song ngữ (trên máy)',
    translateOffLabel: 'Tắt dịch (Ngôn ngữ gốc)',
    searchTargetPlaceholder: 'Chọn ngôn ngữ dịch…',
    translationModeLabel: 'Chế độ dịch',
    translationModeFast: 'Nhanh & Nhẹ',
    translationModeAi: 'Tự nhiên (AI)',
    translationModeFastShort: 'Nhanh',
    translationModeAiShort: 'AI',
    displayModeLabel: 'Hiển thị trên video',
    displayModeBoth: 'Cả hai',
    displayModeOriginal: 'Chỉ gốc',
    displayModeTranslated: 'Chỉ dịch',
    displayModeHidden: 'Ẩn',
    displayModeShow: 'Hiện',
    displayToggleOriginal: 'Phụ đề gốc',
    displayToggleTranslated: 'Bản dịch',
    displayToggleOriginalShort: 'Gốc',
    displayToggleTranslatedShort: 'Dịch',
    appearanceLabel: 'Giao diện phụ đề',
    noLangMatch: 'Không tìm thấy ngôn ngữ phù hợp',
    fontSizeLabel: 'Cỡ chữ phụ đề',
    fontSmall: 'Nhỏ',
    fontMedium: 'Vừa',
    fontLarge: 'Lớn',
    fontXLarge: 'Rất lớn',
    backdropLabel: 'Kiểu nền phụ đề',
    backdropGlass: 'Kính mờ',
    backdropSolid: 'Nền tối',
    backdropOutline: 'Viền chữ',
    startButton: 'Bật phụ đề trực tiếp',
    stopButton: 'Dừng phụ đề',
    openSidePanelButton: 'Mở lịch sử & ghi chú',
    openHistoryButton: 'Lời thoại',
    openStudioButton: 'Tệp → SRT',
    loadingCopy: 'Đang tải…',
    downloadPackFor: (langLabel) => `Tải gói dịch cho ${langLabel}`,
    translationUnavailable: 'Trình duyệt hiện chưa hỗ trợ dịch ngoại tuyến cho cặp ngôn ngữ này.',
  },
  sidepanel: {
    modeLive: 'Trực tiếp',
    modeStudio: 'Tệp → SRT',
    clearTranscriptLabel: 'Xóa phiên này',
    searchPlaceholder: 'Tìm phụ đề…',
    clearSearchLabel: 'Xóa từ khóa tìm kiếm',
    filterLabel: 'Lọc phụ đề',
    tabAll: (count) => `Tất cả (${count})`,
    tabBookmarks: (count) => `Đã ghim (${count})`,
    emptySearchTitle: 'Không tìm thấy câu phù hợp',
    emptySearchDesc: 'Thử đổi từ khóa tìm kiếm khác.',
    emptyBookmarksTitle: 'Chưa có câu nào được ghim',
    emptyBookmarksDesc: 'Bấm biểu tượng ghim hoặc nhấn Alt+B khi xem video.',
    emptyIdleTitle: 'Chưa có lịch sử phụ đề',
    emptyIdleDesc: 'Mở video rồi bấm Bật phụ đề trực tiếp ở trên.',
    emptyListeningTitle: 'Đang nghe video này',
    emptyListeningDesc: 'Mỗi câu nói xong sẽ hiện ở đây.',
    dismissNoticeLabel: 'Đóng thông báo',
    latestButton: 'Mới nhất',
    seekTooltip: (time) => `Nghe lại câu ở ${time}`,
    nonSeekableTooltip: 'Không tua được: lúc ghi câu này TinySub chưa với tới video',
    addBookmarkLabel: 'Ghim câu này',
    removeBookmarkLabel: 'Bỏ ghim câu này',
    replayBlockedError: 'Chưa phát lại được câu này. Hãy bấm phát video một lần hoặc tải lại trang rồi thử lại.',
    shortcutPrefix: 'Nhấn',
    shortcutSuffix: 'để ghim nhanh',
    cueCount: (count) => `${count} câu`,
  },
  studio: VI_STUDIO_MESSAGES,
  history: VI_HISTORY_MESSAGES,
  practice: VI_PRACTICE_MESSAGES,
  words: VI_WORD_MESSAGES,
  savedWords: VI_SAVED_WORD_MESSAGES,
  session: VI_SESSION_MESSAGES,
  overlay: {
    regionAriaLabel: 'Phụ đề trực tiếp, dùng phím mũi tên để di chuyển',
    status: {
      idle: '',
      loading: 'Đang tải…',
      detecting: VI_SESSION_MESSAGES.waitingTitle,
      listening: 'Đang nghe…',
      error: '',
    },
    resetPositionLabel: 'Căn giữa lại phụ đề',
    bookmarkedToast: (line) => `Đã ghim: “${line}”`,
    alreadyBookmarkedToast: (line) => `Câu này đã ghim rồi: “${line}”`,
    noCueToBookmarkToast: 'Chưa có câu phụ đề để ghim',
    detectedLangToast: (langLabel) => `Đã nhận diện: ${langLabel}`,
  },
};

const EN_MESSAGES: AppMessages = {
  localeToggleLabel: 'Switch to Vietnamese',
  useDarkTheme: 'Switch to dark theme',
  useLightTheme: 'Switch to light theme',
  status: {
    idle: 'Ready',
    loading: 'Loading…',
    detecting: 'Waiting for speech',
    listening: 'Listening',
    error: 'Error',
  },
  popup: {
    settingsAriaLabel: 'Subtitle settings',
    videoLangLabel: 'Video language',
    autoLangLabel: 'Auto-detect language',
    searchLangPlaceholder: 'Search languages…',
    translateLabel: 'Bilingual translation (on-device)',
    translateOffLabel: 'Off (Original only)',
    searchTargetPlaceholder: 'Search target language…',
    translationModeLabel: 'Translation mode',
    translationModeFast: 'Fast & Light',
    translationModeAi: 'Natural (AI)',
    translationModeFastShort: 'Fast',
    translationModeAiShort: 'AI',
    displayModeLabel: 'Video subtitles',
    displayModeBoth: 'Both',
    displayModeOriginal: 'Original',
    displayModeTranslated: 'Trans.',
    displayModeHidden: 'Hide',
    displayModeShow: 'Show',
    displayToggleOriginal: 'Original',
    displayToggleTranslated: 'Translation',
    displayToggleOriginalShort: 'Orig.',
    displayToggleTranslatedShort: 'Trans.',
    appearanceLabel: 'Subtitle style',
    noLangMatch: 'No matching language',
    fontSizeLabel: 'Subtitle size',
    fontSmall: 'Small',
    fontMedium: 'Medium',
    fontLarge: 'Large',
    fontXLarge: 'XL',
    backdropLabel: 'Subtitle backdrop',
    backdropGlass: 'Glass',
    backdropSolid: 'Solid',
    backdropOutline: 'Outline',
    startButton: 'Start live subtitles',
    stopButton: 'Stop subtitles',
    openSidePanelButton: 'Open transcript & notes',
    openHistoryButton: 'Transcript',
    openStudioButton: 'File → SRT',
    loadingCopy: 'Loading…',
    downloadPackFor: (langLabel) => `Download translation pack for ${langLabel}`,
    translationUnavailable: 'Offline translation for this language pair is not supported here.',
  },
  sidepanel: {
    modeLive: 'Live',
    modeStudio: 'File → SRT',
    clearTranscriptLabel: 'Delete this session',
    searchPlaceholder: 'Search transcript…',
    clearSearchLabel: 'Clear search query',
    filterLabel: 'Filter cues',
    tabAll: (count) => `All (${count})`,
    tabBookmarks: (count) => `Saved (${count})`,
    emptySearchTitle: 'No matching lines',
    emptySearchDesc: 'Try a different search keyword.',
    emptyBookmarksTitle: 'No bookmarked lines yet',
    emptyBookmarksDesc: 'Click the bookmark icon or press Alt+B while watching.',
    emptyIdleTitle: 'No transcript yet',
    emptyIdleDesc: 'Open a video, then press Start live subtitles above.',
    emptyListeningTitle: 'Listening to this video',
    emptyListeningDesc: 'Each finished line will appear here.',
    dismissNoticeLabel: 'Dismiss notice',
    latestButton: 'Latest',
    seekTooltip: (time) => `Replay the line at ${time}`,
    nonSeekableTooltip: 'Cannot seek: TinySub could not reach the video when this line was saved',
    addBookmarkLabel: 'Bookmark cue',
    removeBookmarkLabel: 'Remove bookmark',
    replayBlockedError: 'Could not replay this line. Play the video once or reload the page, then try again.',
    shortcutPrefix: 'Press',
    shortcutSuffix: 'to quick bookmark',
    cueCount: (count) => (count === 1 ? '1 cue' : `${count} cues`),
  },
  studio: EN_STUDIO_MESSAGES,
  history: EN_HISTORY_MESSAGES,
  practice: EN_PRACTICE_MESSAGES,
  words: EN_WORD_MESSAGES,
  savedWords: EN_SAVED_WORD_MESSAGES,
  session: EN_SESSION_MESSAGES,
  overlay: {
    regionAriaLabel: 'Live subtitles, use arrow keys to move',
    status: {
      idle: '',
      loading: 'Loading…',
      detecting: EN_SESSION_MESSAGES.waitingTitle,
      listening: 'Listening…',
      error: '',
    },
    resetPositionLabel: 'Reset subtitle position',
    bookmarkedToast: (line) => `Saved: “${line}”`,
    alreadyBookmarkedToast: (line) => `Already saved: “${line}”`,
    noCueToBookmarkToast: 'No subtitle cue to bookmark yet',
    detectedLangToast: (langLabel) => `Detected: ${langLabel}`,
  },
};

const MESSAGE_TABLES: Readonly<Record<AppLocale, AppMessages>> = {
  vi: VI_MESSAGES,
  en: EN_MESSAGES,
};

export function detectDefaultLocale(languageTag?: string): AppLocale {
  const raw = languageTag ?? (typeof navigator !== 'undefined' ? navigator.language : 'vi');
  return raw.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

export function resolveLocale(value: unknown): AppLocale {
  if (value === 'vi' || value === 'en') return value;
  return detectDefaultLocale();
}

export function getMessages(locale: AppLocale): AppMessages {
  return MESSAGE_TABLES[locale];
}
