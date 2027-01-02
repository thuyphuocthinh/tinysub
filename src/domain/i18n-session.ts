import type { SessionErrorCode } from './session-error';

export interface SessionMessages {
  readonly waitingTitle: string;
  readonly waitingHint: string;
  readonly errors: Readonly<Record<SessionErrorCode, string>>;
  readonly firstDownload: string;
  readonly downloadLabel: string;
  readonly retryButton: string;
  readonly retryFromPopup: string;
  readonly stopShort: string;
  readonly continueSubtitles: string;
  readonly hiddenNotice: string;
  readonly showAgain: string;
  readonly runningElsewhere: (tabTitle: string) => string;
  readonly otherTab: string;
  readonly goToTab: string;
  readonly moveHere: string;
  readonly fastHint: string;
  readonly aiHint: string;
  readonly aiFallbackHint: string;
  readonly aiUnsupportedHint: string;
  readonly subtitlesOnToast: string;
  readonly subtitlesOffToast: string;
  readonly shortcutHint: string;
  readonly shortcutMissing: string;
  readonly changeShortcut: string;
  readonly packMissing: (language: string) => string;
  readonly playerAccess: (site: string) => string;
  readonly playerAllow: string;
  readonly playerLater: string;
}

export const VI_SESSION_MESSAGES: SessionMessages = {
  waitingTitle: 'Đang chờ tiếng nói…',
  waitingHint: 'Hãy phát video hoặc chọn ngôn ngữ.',
  errors: {
    unsupported_page: 'Trang này không cho phép hiện phụ đề. Hãy mở một trang web có video.',
    capture_failed: 'Không lấy được âm thanh của tab này. Hãy tải lại trang rồi bấm Thử lại.',
    download_failed: 'Không tải được gói ngôn ngữ. Hãy kiểm tra mạng rồi bấm Thử lại.',
    start_failed: 'Không bật được phụ đề. Hãy tải lại trang rồi bấm Thử lại.',
    audio_failed: 'Phụ đề đã dừng vì không xử lý được âm thanh. Hãy bấm Thử lại.',
  },
  firstDownload: 'Lần đầu cần tải gói ngôn ngữ, lần sau sẽ nhanh hơn.',
  downloadLabel: 'Tiến độ tải gói ngôn ngữ',
  retryButton: 'Thử lại',
  retryFromPopup: 'Chưa bật được phụ đề trên trang này. Với trang mới mở, Chrome cần bạn bấm biểu tượng TinySub trên thanh công cụ một lần, rồi bật phụ đề ở đó.',
  stopShort: 'Dừng',
  continueSubtitles: 'Tiếp tục phụ đề',
  hiddenNotice: 'Phụ đề đang ẩn trên video, lịch sử vẫn được ghi.',
  showAgain: 'Hiện lại',
  runningElsewhere: (tabTitle) => `Đang chạy ở: ${tabTitle}`,
  otherTab: 'một tab khác',
  goToTab: 'Tới tab đó',
  moveHere: 'Chuyển phụ đề sang tab này',
  fastHint: 'Nhanh: hiện gần như ngay',
  aiHint: 'AI: câu tự nhiên hơn, chậm hơn',
  aiFallbackHint: 'AI chưa sẵn sàng, tạm dùng Nhanh',
  aiUnsupportedHint: 'Nhanh: hiện gần như ngay. Máy hoặc ngôn ngữ này chưa có AI.',
  subtitlesOnToast: 'Đã bật phụ đề',
  subtitlesOffToast: 'Đã tắt phụ đề',
  shortcutHint: 'bật/tắt nhanh',
  shortcutMissing: 'Chưa có phím tắt bật/tắt',
  changeShortcut: 'Đổi phím',
  packMissing: (language) =>
    `Chưa có gói dịch cho ${language}. Bấm biểu tượng TinySub trên thanh công cụ để tải, chỉ cần một lần.`,
  playerAccess: (site) =>
    `Video phát từ ${site}. Cho phép TinySub tua video ở đó để bấm câu là nghe lại? Quyền này chỉ dùng để tua, không gửi gì ra ngoài.`,
  playerAllow: 'Cho phép',
  playerLater: 'Để sau',
};

export const EN_SESSION_MESSAGES: SessionMessages = {
  waitingTitle: 'Waiting for speech…',
  waitingHint: 'Play the video or choose a language.',
  errors: {
    unsupported_page: 'This page does not allow subtitles. Open a web page with a video.',
    capture_failed: 'Could not get audio from this tab. Reload the page, then press Try again.',
    download_failed: 'Could not download the language pack. Check your connection, then press Try again.',
    start_failed: 'Could not start subtitles. Reload the page, then press Try again.',
    audio_failed: 'Subtitles stopped because the audio could not be processed. Press Try again.',
  },
  firstDownload: 'The language pack downloads the first time. Next time will be faster.',
  downloadLabel: 'Language pack download progress',
  retryButton: 'Try again',
  retryFromPopup: 'Subtitles could not start on this page. For a newly opened page, Chrome needs you to press the TinySub icon on the toolbar once and start there.',
  stopShort: 'Stop',
  continueSubtitles: 'Continue subtitles',
  hiddenNotice: 'Subtitles are hidden on the video, but the transcript is still recorded.',
  showAgain: 'Show',
  runningElsewhere: (tabTitle) => `Running in: ${tabTitle}`,
  otherTab: 'another tab',
  goToTab: 'Go to tab',
  moveHere: 'Move subtitles to this tab',
  fastHint: 'Fast: appears almost instantly',
  aiHint: 'AI: more natural, but slower',
  aiFallbackHint: 'AI is not ready yet, using Fast for now',
  aiUnsupportedHint: 'Fast: appears almost instantly. No AI for this device or language yet.',
  subtitlesOnToast: 'Subtitles on',
  subtitlesOffToast: 'Subtitles off',
  shortcutHint: 'to turn on or off',
  shortcutMissing: 'No on/off shortcut set',
  changeShortcut: 'Change',
  packMissing: (language) =>
    `The translation pack for ${language} is missing. Click the TinySub icon on the toolbar to download it once.`,
  playerAccess: (site) =>
    `This video plays from ${site}. Let TinySub seek it so you can click a line to replay it? This is only used for seeking and nothing leaves your device.`,
  playerAllow: 'Allow',
  playerLater: 'Not now',
};
