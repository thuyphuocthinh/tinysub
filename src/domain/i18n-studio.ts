export interface StudioMessages {
  readonly dropTitle: string;
  readonly dropSubtitle: string;
  readonly changeFileButton: string;
  readonly startButton: string;
  readonly cancelButton: string;
  readonly retryButton: string;
  readonly downloadAndTranslateButton: (langLabel: string) => string;
  readonly stageDecoding: string;
  readonly stageLoading: string;
  readonly stageDetecting: string;
  readonly stageTranscribing: (percent: number) => string;
  readonly stageTranslating: (done: number, total: number) => string;
  readonly completedSummary: (cues: number, speedLabel: string) => string;
  readonly noSpeechTitle: string;
  readonly noSpeechDesc: string;
  readonly editCueLabel: string;
  readonly saveCueLabel: string;
  readonly cancelEditLabel: string;
  readonly originalPlaceholder: string;
  readonly translatedPlaceholder: string;
  readonly playAtTooltip: (time: string) => string;
  readonly errorEmptyFile: string;
  readonly errorFileTooLarge: string;
  readonly errorUnsupportedFormat: string;
  readonly errorDecodeFailed: string;
  readonly errorEmptyAudio: string;
  readonly errorGeneric: string;
}

export const VI_STUDIO_MESSAGES: StudioMessages = {
  dropTitle: 'Bấm để chọn hoặc kéo thả video, audio',
  dropSubtitle: 'Hỗ trợ MP4, WebM, MP3, M4A, WAV (tối đa 250 MB) · Xử lý 100% trên máy',
  changeFileButton: 'Đổi tệp',
  startButton: 'Tạo phụ đề ngay',
  cancelButton: 'Hủy',
  retryButton: 'Thử lại',
  downloadAndTranslateButton: (langLabel) => `Tải gói dịch cho ${langLabel} & dịch ngay`,
  stageDecoding: 'Đang tách âm thanh…',
  stageLoading: 'Đang chuẩn bị…',
  stageDetecting: 'Đang nhận diện ngôn ngữ…',
  stageTranscribing: (percent) => `Đang bóc phụ đề… ${percent}%`,
  stageTranslating: (done, total) => `Đang dịch song ngữ… ${done}/${total}`,
  completedSummary: (cues, speedLabel) => `${cues} câu · hoàn tất (${speedLabel})`,
  noSpeechTitle: 'Không phát hiện lời thoại',
  noSpeechDesc: 'Tệp này có thể chỉ có nhạc nền hoặc âm lượng quá nhỏ.',
  editCueLabel: 'Sửa câu phụ đề',
  saveCueLabel: 'Lưu chỉnh sửa',
  cancelEditLabel: 'Hủy sửa',
  originalPlaceholder: 'Nội dung phụ đề gốc…',
  translatedPlaceholder: 'Nội dung bản dịch (tùy chọn)…',
  playAtTooltip: (time) => `Nghe từ ${time}`,
  errorEmptyFile: 'Tệp rỗng, vui lòng chọn tệp hợp lệ.',
  errorFileTooLarge: 'Tệp vượt quá 250 MB. Hãy tách nhỏ hoặc nén nhẹ trước khi xử lý.',
  errorUnsupportedFormat: 'Định dạng tệp chưa được hỗ trợ. Hãy chọn MP4, WebM, MP3, M4A hoặc WAV.',
  errorDecodeFailed: 'Không thể giải mã âm thanh từ tệp này (codec không hỗ trợ hoặc tệp hỏng).',
  errorEmptyAudio: 'Tệp không có dữ liệu âm thanh.',
  errorGeneric: 'Không thể tạo phụ đề cho tệp này lúc này.',
};

export const EN_STUDIO_MESSAGES: StudioMessages = {
  dropTitle: 'Choose or drop a video or audio file',
  dropSubtitle: 'MP4, WebM, MP3, M4A, WAV (up to 250 MB) · 100% offline on your device',
  changeFileButton: 'Change',
  startButton: 'Generate subtitles',
  cancelButton: 'Cancel',
  retryButton: 'Try again',
  downloadAndTranslateButton: (langLabel) => `Download ${langLabel} translation & translate now`,
  stageDecoding: 'Decoding audio…',
  stageLoading: 'Loading…',
  stageDetecting: 'Detecting language…',
  stageTranscribing: (percent) => `Transcribing… ${percent}%`,
  stageTranslating: (done, total) => `Translating… ${done}/${total}`,
  completedSummary: (cues, speedLabel) => `${cues} cues · done (${speedLabel})`,
  noSpeechTitle: 'No speech detected',
  noSpeechDesc: 'This recording may only contain music or silence.',
  editCueLabel: 'Edit subtitle cue',
  saveCueLabel: 'Save edit',
  cancelEditLabel: 'Cancel edit',
  originalPlaceholder: 'Original subtitle text…',
  translatedPlaceholder: 'Translated text (optional)…',
  playAtTooltip: (time) => `Play from ${time}`,
  errorEmptyFile: 'This file is empty. Please choose a valid media file.',
  errorFileTooLarge: 'File exceeds 250 MB. Please trim or compress it first.',
  errorUnsupportedFormat: 'Unsupported format. Please pick MP4, WebM, MP3, M4A, or WAV.',
  errorDecodeFailed: 'Could not decode audio from this file (unsupported codec or corrupt file).',
  errorEmptyAudio: 'No audio track found in this file.',
  errorGeneric: 'Could not transcribe this file right now.',
};
