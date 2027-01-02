export interface PracticeMessages {
  readonly start: string;
  readonly title: string;
  readonly listen: string;
  readonly speak: string;
  readonly leave: string;
  readonly previous: string;
  readonly next: string;
  readonly speed: string;
  readonly part: string;
  readonly wholeLine: string;
  readonly showTranslation: string;
  readonly hideTranslation: string;
  readonly unavailable: string;
  readonly dismiss: string;
}

export const VI_PRACTICE_MESSAGES: PracticeMessages = {
  start: 'Luyện nói theo câu này',
  title: 'Luyện nói theo',
  listen: 'Nghe',
  speak: 'Đến lượt bạn',
  leave: 'Thoát',
  previous: 'Câu trước',
  next: 'Câu sau',
  speed: 'Tốc độ',
  part: 'Đoạn',
  wholeLine: 'Cả câu',
  showTranslation: 'Hiện bản dịch',
  hideTranslation: 'Ẩn bản dịch',
  unavailable:
    'Chưa điều khiển được video trên trang này. Hãy bấm phát video một lần rồi thử lại.',
  dismiss: 'Đóng',
};

export const EN_PRACTICE_MESSAGES: PracticeMessages = {
  start: 'Practice this line',
  title: 'Speak along',
  listen: 'Listen',
  speak: 'Your turn',
  leave: 'Exit',
  previous: 'Previous line',
  next: 'Next line',
  speed: 'Speed',
  part: 'Part',
  wholeLine: 'Whole line',
  showTranslation: 'Show translation',
  hideTranslation: 'Hide translation',
  unavailable: 'The video on this page could not be controlled. Press play on it once, then try again.',
  dismiss: 'Close',
};
