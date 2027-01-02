export interface WordMessages {
  readonly lineLabel: string;
  readonly hint: string;
  readonly inThisLine: string;
  readonly searching: string;
  readonly guessNote: string;
  readonly otherMeanings: string;
  readonly englishMeanings: string;
  readonly showMore: string;
  readonly nothingFound: string;
  readonly downloadPack: string;
  readonly downloading: string;
  readonly downloadFailed: string;
  readonly close: string;
  readonly source: (name: string) => string;
  readonly replay: (time: string) => string;
  readonly speak: (word: string) => string;
  readonly speakUnavailable: string;
  readonly installVoice: string;
  /** Loại từ ít gặp thì không ghi nhãn. */
  readonly kinds: Readonly<Record<string, string>>;
}

export const VI_WORD_MESSAGES: WordMessages = {
  lineLabel: 'Bấm một từ để xem nghĩa',
  hint: 'Bấm vào một từ trong câu để xem nghĩa.',
  inThisLine: 'Trong câu này',
  searching: 'Đang tìm nghĩa…',
  guessNote: 'Máy đoán, có lúc chưa đúng.',
  otherMeanings: 'Trong từ điển',
  englishMeanings: 'Nghĩa tiếng Anh trong từ điển',
  showMore: 'Xem thêm nghĩa',
  nothingFound: 'Chưa tìm thấy nghĩa của từ này.',
  downloadPack: 'Tải gói dịch để xem nghĩa trong câu',
  downloading: 'Đang tải gói dịch…',
  downloadFailed: 'Chưa tải được gói dịch. Kiểm tra mạng rồi thử lại.',
  close: 'Đóng nghĩa của từ',
  source: (name) => `Nguồn: ${name}`,
  replay: (time) => `Nghe lại từ ${time}`,
  speak: (word) => `Nghe phát âm ${word}`,
  speakUnavailable: 'Cách bật phát âm tiếng Nhật',
  installVoice:
    'Máy chưa có giọng đọc tiếng Nhật. Trên Windows: mở Cài đặt, Thời gian và ngôn ngữ, Giọng nói, thêm tiếng Nhật, rồi tắt hẳn Chrome và mở lại.',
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
    prt: 'trợ từ',
    aux: 'trợ động từ',
    ctr: 'từ đếm',
    suf: 'hậu tố',
    pref: 'tiền tố',
    exp: 'cụm từ',
  },
};

export const EN_WORD_MESSAGES: WordMessages = {
  lineLabel: 'Press a word to see its meaning',
  hint: 'Press a word in a line to see what it means.',
  inThisLine: 'In this line',
  searching: 'Looking it up…',
  guessNote: 'This is a guess and can be wrong.',
  otherMeanings: 'In the dictionary',
  englishMeanings: 'English meaning in the dictionary',
  showMore: 'Show more meanings',
  nothingFound: 'No meaning found for this word.',
  downloadPack: 'Download translation to see the meaning in this line',
  downloading: 'Downloading translation…',
  downloadFailed: 'The translation could not be downloaded. Check your connection and try again.',
  close: 'Close the meaning',
  source: (name) => `Source: ${name}`,
  replay: (time) => `Replay from ${time}`,
  speak: (word) => `Hear ${word}`,
  speakUnavailable: 'How to turn on Japanese pronunciation',
  installVoice:
    'This computer has no Japanese voice. On Windows, open Settings, Time & language, Speech, add Japanese, then quit Chrome and open it again.',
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
    prt: 'particle',
    aux: 'auxiliary',
    ctr: 'counter',
    suf: 'suffix',
    pref: 'prefix',
    exp: 'expression',
  },
};
