export interface WordMessages {
  readonly lineLabel: string;
  readonly hint: string;
  readonly inThisLine: string;
  readonly searching: string;
  readonly guessNote: string;
  readonly otherMeanings: string;
  readonly showMore: string;
  readonly nothingFound: string;
  readonly downloadPack: string;
  readonly downloading: string;
  readonly downloadFailed: string;
  readonly close: string;
  readonly source: string;
  readonly replay: (time: string) => string;
  readonly speak: (word: string) => string;
  /** Loại từ ít gặp thì không ghi nhãn. */
  readonly kinds: Readonly<Record<string, string>>;
}

export const VI_WORD_MESSAGES: WordMessages = {
  lineLabel: 'Bấm một từ để xem nghĩa',
  hint: 'Bấm vào một từ tiếng Anh để xem nghĩa.',
  inThisLine: 'Trong câu này',
  searching: 'Đang tìm nghĩa…',
  guessNote: 'Máy đoán, có lúc chưa đúng.',
  otherMeanings: 'Trong từ điển',
  showMore: 'Xem thêm nghĩa',
  nothingFound: 'Chưa tìm thấy nghĩa của từ này.',
  downloadPack: 'Tải gói dịch để xem nghĩa trong câu',
  downloading: 'Đang tải gói dịch…',
  downloadFailed: 'Chưa tải được gói dịch. Kiểm tra mạng rồi thử lại.',
  close: 'Đóng nghĩa của từ',
  source: 'Nguồn: Wiktionary',
  replay: (time) => `Nghe lại từ ${time}`,
  speak: (word) => `Nghe phát âm ${word}`,
  kinds: {
    noun: 'danh từ',
    verb: 'động từ',
    adj: 'tính từ',
    adv: 'trạng từ',
    prep: 'giới từ',
    pron: 'đại từ',
    conj: 'liên từ',
    intj: 'thán từ',
    name: 'tên riêng',
    abbrev: 'viết tắt',
  },
};

export const EN_WORD_MESSAGES: WordMessages = {
  lineLabel: 'Press a word to see its meaning',
  hint: 'Press an English word to see what it means.',
  inThisLine: 'In this line',
  searching: 'Looking it up…',
  guessNote: 'This is a guess and can be wrong.',
  otherMeanings: 'In the dictionary',
  showMore: 'Show more meanings',
  nothingFound: 'No meaning found for this word.',
  downloadPack: 'Download translation to see the meaning in this line',
  downloading: 'Downloading translation…',
  downloadFailed: 'The translation could not be downloaded. Check your connection and try again.',
  close: 'Close the meaning',
  source: 'Source: Wiktionary',
  replay: (time) => `Replay from ${time}`,
  speak: (word) => `Hear ${word}`,
  kinds: {
    noun: 'noun',
    verb: 'verb',
    adj: 'adjective',
    adv: 'adverb',
    prep: 'preposition',
    pron: 'pronoun',
    conj: 'conjunction',
    intj: 'interjection',
    name: 'name',
    abbrev: 'abbreviation',
  },
};
