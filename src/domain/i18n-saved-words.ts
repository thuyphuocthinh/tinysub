export interface SavedWordMessages {
  readonly save: string;
  readonly saved: string;
  readonly saveThisLine: string;
  readonly whereToFind: string;
  readonly privateWindow: string;
  readonly full: string;
  readonly saveFailed: string;
  readonly switchLabel: string;
  readonly sessionsSection: string;
  readonly wordsSection: (count: number) => string;
  readonly title: string;
  readonly count: (count: number) => string;
  readonly found: (count: number) => string;
  readonly searchPlaceholder: string;
  readonly hideMeanings: string;
  readonly revealMeaning: (word: string) => string;
  readonly reveal: string;
  readonly emptyTitle: string;
  readonly emptyDesc: string;
  readonly deleteWord: (word: string) => string;
  readonly deleted: (word: string) => string;
  readonly undo: string;
  readonly sheet: string;
  readonly sheetHint: string;
  readonly csvHint: string;
  readonly ankiHint: string;
  readonly columnWord: string;
  readonly columnMeaning: string;
  readonly columnDictionary: string;
  readonly columnLine: string;
  readonly columnTranslation: string;
  readonly columnVideo: string;
  readonly source: string;
}

export const VI_SAVED_WORD_MESSAGES: SavedWordMessages = {
  save: 'Lưu từ',
  saved: 'Đã lưu, bấm để bỏ',
  saveThisLine: 'Lưu thêm câu này',
  whereToFind: 'Xem lại ở Phiên trước, mục Từ đã lưu.',
  privateWindow: 'Đang ở cửa sổ ẩn danh nên không lưu từ.',
  full: 'Đã đủ 1.000 từ. Xóa bớt từ cũ rồi lưu lại.',
  saveFailed: 'Chưa lưu được xuống máy. Thử lại sau nhé.',
  switchLabel: 'Chọn phần muốn xem lại',
  sessionsSection: 'Phiên đã xem',
  wordsSection: (count) => `Từ đã lưu (${count})`,
  title: 'Từ đã lưu',
  count: (count) => `${count} từ`,
  found: (count) => `Tìm thấy ${count} từ`,
  searchPlaceholder: 'Tìm từ, nghĩa hoặc câu…',
  hideMeanings: 'Che nghĩa',
  revealMeaning: (word) => `Xem nghĩa của ${word}`,
  reveal: 'Xem nghĩa',
  emptyTitle: 'Chưa lưu từ nào',
  emptyDesc: 'Bấm vào một từ trong câu tiếng Anh, rồi bấm Lưu từ.',
  deleteWord: (word) => `Xóa từ ${word}`,
  deleted: (word) => `Đã xóa “${word}”`,
  undo: 'Hoàn tác',
  sheet: 'Tải trang ôn',
  sheetHint: 'Từ, nghĩa và câu chứa từ. Mở bằng trình duyệt và in được',
  csvHint: 'Mở bằng Excel',
  ankiHint: 'Tệp thẻ học cho Anki: có câu ví dụ và phát âm. Trong Anki chọn File, rồi Import',
  columnWord: 'Từ',
  columnMeaning: 'Nghĩa',
  columnDictionary: 'Từ điển (Wiktionary, CC BY-SA 4.0)',
  columnLine: 'Câu gốc',
  columnTranslation: 'Bản dịch',
  columnVideo: 'Video',
  source: 'Nghĩa từ điển: Wiktionary tiếng Việt, CC BY-SA 4.0. Nghĩa trong câu do máy dịch, có lúc chưa đúng.',
};

export const EN_SAVED_WORD_MESSAGES: SavedWordMessages = {
  save: 'Save word',
  saved: 'Saved, press to remove',
  saveThisLine: 'Save this line too',
  whereToFind: 'Find it under Past sessions, Saved words.',
  privateWindow: 'Words are not saved in an incognito window.',
  full: 'You have 1,000 saved words. Delete some, then save again.',
  saveFailed: 'The word could not be saved on this device. Try again later.',
  switchLabel: 'Choose what to review',
  sessionsSection: 'Sessions',
  wordsSection: (count) => `Saved words (${count})`,
  title: 'Saved words',
  count: (count) => `${count} ${count === 1 ? 'word' : 'words'}`,
  found: (count) => `Found ${count} ${count === 1 ? 'word' : 'words'}`,
  searchPlaceholder: 'Search words, meanings or lines…',
  hideMeanings: 'Hide meanings',
  revealMeaning: (word) => `Show the meaning of ${word}`,
  reveal: 'Show meaning',
  emptyTitle: 'No saved words yet',
  emptyDesc: 'Press a word in an English line, then press Save word.',
  deleteWord: (word) => `Delete ${word}`,
  deleted: (word) => `Deleted “${word}”`,
  undo: 'Undo',
  sheet: 'Download study sheet',
  sheetHint: 'Words, meanings and the lines they came from. Opens in any browser and prints well',
  csvHint: 'Open in Excel',
  ankiHint: 'Flashcards for Anki, with example lines and pronunciation. In Anki choose File, then Import',
  columnWord: 'Word',
  columnMeaning: 'Meaning',
  columnDictionary: 'Dictionary (Wiktionary, CC BY-SA 4.0)',
  columnLine: 'Original',
  columnTranslation: 'Translation',
  columnVideo: 'Video',
  source: 'Dictionary meanings: Vietnamese Wiktionary, CC BY-SA 4.0. Meanings in the line are machine translated and can be wrong.',
};
