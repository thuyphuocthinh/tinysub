/** Đọc từ bằng giọng có sẵn của máy. Giọng chạy trên mạng bị bỏ qua, vì nó gửi chữ ra ngoài. */
type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'voiceURI'>;

/** Chậm hơn nói thường một chút để nghe rõ từng âm. */
const SPEAKING_RATE = 0.9;

export function pickLocalEnglishVoice<T extends Voice>(voices: readonly T[]): T | null {
  const local = voices.filter(({ lang, localService }) => localService && /^en(?:[-_]|$)/i.test(lang));
  return local.find(({ lang }) => /^en[-_]US$/i.test(lang)) ?? local[0] ?? null;
}

/** Trả về mã của giọng đọc được, hoặc null khi máy không có giọng tiếng Anh nào. */
export function findVoiceId(): string | null {
  return pickLocalEnglishVoice(window.speechSynthesis.getVoices())?.voiceURI ?? null;
}

/** Chrome nạp danh sách giọng trễ hơn lúc mở trang. */
export function watchVoices(onChange: () => void): () => void {
  window.speechSynthesis.addEventListener('voiceschanged', onChange);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', onChange);
}

/** Bấm liên tiếp thì bỏ từ đang đọc dở, không xếp hàng. */
export function speakWord(word: string): void {
  const voice = pickLocalEnglishVoice(window.speechSynthesis.getVoices());
  if (!voice) return;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = SPEAKING_RATE;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
