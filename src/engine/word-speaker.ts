import type { LookupLanguage } from '../domain/word-lookup';

/** Đọc từ bằng giọng có sẵn của máy. Giọng chạy trên mạng bị bỏ qua, vì nó gửi chữ ra ngoài. */
type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'voiceURI'>;

/** Danh sách giọng còn trống thì chưa kết luận được là máy thiếu giọng. */
export type VoiceState = 'unknown' | 'missing' | 'ready';

/** Chậm hơn nói thường một chút để nghe rõ từng âm. */
const SPEAKING_RATE = 0.9;
const PREFERRED: Readonly<Record<LookupLanguage, string>> = { en: 'en-us', ja: 'ja-jp' };

function readTag({ lang }: Pick<Voice, 'lang'>): string {
  return lang.toLowerCase().replace('_', '-');
}

export function pickLocalVoice<T extends Voice>(voices: readonly T[], lang: LookupLanguage): T | null {
  const local = voices.filter((voice) => voice.localService && readTag(voice).split('-')[0] === lang);
  return local.find((voice) => readTag(voice) === PREFERRED[lang]) ?? local[0] ?? null;
}

export function getVoiceState(lang: LookupLanguage): VoiceState {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return 'unknown';
  return pickLocalVoice(voices, lang) ? 'ready' : 'missing';
}

/** Chrome nạp danh sách giọng trễ hơn lúc mở trang. */
export function watchVoices(onChange: () => void): () => void {
  window.speechSynthesis.addEventListener('voiceschanged', onChange);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', onChange);
}

/** Bấm liên tiếp thì bỏ từ đang đọc dở, không xếp hàng. */
export function speakWord(text: string, lang: LookupLanguage): void {
  const voice = pickLocalVoice(window.speechSynthesis.getVoices(), lang);
  if (!voice) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = SPEAKING_RATE;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
