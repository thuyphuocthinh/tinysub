import { CaptionPipeline } from '../../src/domain/caption-pipeline';
import { toCaptionTokens } from '../../src/domain/caption-tokens';
import type { TinyAsrLanguageCode, TinyAsrWord } from '../../src/domain/tinyasr.types';
import type { LiveTranscriptState } from '../../src/domain/transcript.store';
import type { PaceResult } from './protocol';
import { type BenchSession, CHUNK_SAMPLES } from './session';

const CHUNK_SEC = 0.04;
const TRAILING_SILENCE_SEC = 4;
/** Mốc của từ có thể sớm hoặc muộn một chút so với lúc chữ hiện. */
const WORD_TIME_TOLERANCE_SEC = 0.3;

interface ShownCaption {
  readonly at: number;
  readonly words: readonly string[];
}

interface SpokenWord {
  readonly text: string;
  readonly previous: string | null;
  readonly endSec: number;
  readonly committedAt: number;
}

const simplify = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function toWords(text: string, lang: string): readonly string[] {
  return toCaptionTokens(text.split(' ').map((item) => ({ text: item })), lang)
    .map((token) => simplify(token.text))
    .filter(Boolean);
}

function toSpokenWords(words: readonly TinyAsrWord[], committedAt: number): readonly SpokenWord[] {
  return words.flatMap((word, index) => {
    if (word.end === undefined) return [];
    const before = words[index - 1];
    const previous = before ? simplify(before.text) : null;
    return [{ text: simplify(word.text), previous, endSec: word.end, committedAt }];
  });
}

/** Lần đầu từ này hiện ra; phải đứng sau đúng từ trước nó để không nhầm với từ trùng. */
function findDelay(word: SpokenWord, shown: readonly ShownCaption[]): number {
  const first = shown.find(({ at, words }) => {
    if (at < word.endSec - WORD_TIME_TOLERANCE_SEC || at > word.committedAt) return false;
    return words.some((text, i) => {
      const follows = word.previous === null || i === 0 || words[i - 1] === word.previous;
      return text === word.text && follows;
    });
  });
  return Math.max(0, (first?.at ?? word.committedAt) - word.endSec);
}

/** Chữ đã hiện mà bị đổi; sang câu mới thì không tính. */
function countRewrites(shown: readonly ShownCaption[]): number {
  return shown.filter(({ words }, index) => {
    const before = shown[index - 1]?.words ?? [];
    const firstChange = before.findIndex((word, i) => word !== words[i]);
    return firstChange > 0;
  }).length;
}

/** Nhân ma trận cỡ cố định, giống việc mà bộ nhận diện làm nhiều nhất. */
function timeFixedWork(): number {
  const size = 256;
  const left = new Float32Array(size * size).fill(1.5);
  const right = new Float32Array(size * size).fill(0.5);
  const out = new Float32Array(size * size);
  const startedAt = performance.now();
  for (let round = 0; round < 4; round += 1) {
    for (let row = 0; row < size; row += 1) {
      for (let inner = 0; inner < size; inner += 1) {
        const scale = left[row * size + inner] ?? 0;
        for (let column = 0; column < size; column += 1) {
          const at = row * size + column;
          out[at] = (out[at] ?? 0) + scale * (right[inner * size + column] ?? 0);
        }
      }
    }
  }
  return performance.now() - startedAt;
}

/** Lấy trung vị của nhiều lần để bỏ qua một lần máy bị ngắt quãng. */
function measureCpu(): number {
  const runs = Array.from({ length: 9 }, timeFixedWork).sort((a, b) => a - b);
  return runs[4] ?? 0;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Gửi âm thanh đúng tốc độ thật, rồi thêm một quãng im lặng để câu cuối được chốt. */
async function play(session: BenchSession, samples: Float32Array, elapsed: () => number): Promise<void> {
  const total = samples.length + TRAILING_SILENCE_SEC * 16_000;
  for (let at = 0, due = CHUNK_SEC; at < total; at += CHUNK_SAMPLES, due += CHUNK_SEC) {
    const ahead = due - elapsed();
    if (ahead > 0) await sleep(ahead * 1_000);
    const chunk = new Float32Array(CHUNK_SAMPLES);
    chunk.set(samples.subarray(at, at + CHUNK_SAMPLES));
    session.push(chunk, Date.now());
  }
}

/** Nghe như app đang chạy và báo ra từng lần lời thoại thay đổi. */
export async function streamTranscript(
  session: BenchSession,
  lang: TinyAsrLanguageCode,
  samples: Float32Array,
  onTranscript: (transcript: LiveTranscriptState, startedAt: number) => void,
): Promise<void> {
  const captions = new CaptionPipeline();
  captions.setLanguage(lang);
  const startedAt = Date.now();
  session.start((events) => {
    captions.push(events);
    onTranscript(captions.transcript, startedAt);
  });
  await play(session, samples, () => (Date.now() - startedAt) / 1_000);
  session.stop();
}

/** Phát âm thanh đúng tốc độ thật và ghi lại phụ đề hiện ra lúc nào. */
export async function measurePace(
  session: BenchSession,
  lang: TinyAsrLanguageCode,
  samples: Float32Array,
): Promise<PaceResult> {
  const captions = new CaptionPipeline();
  captions.setLanguage(lang);
  const cpuBefore = measureCpu();
  const shown: ShownCaption[] = [];
  const spoken: SpokenWord[] = [];
  const startedAt = performance.now();
  const elapsed = (): number => (performance.now() - startedAt) / 1_000;
  session.start((events) => {
    captions.push(events);
    const at = elapsed();
    const { committedLine, liveLine } = captions.display;
    shown.push({ at, words: toWords(`${committedLine} ${liveLine}`.trim(), lang) });
    for (const event of events) {
      if (event.type === 'commit') spoken.push(...toSpokenWords(event.words, at));
    }
  });
  await play(session, samples, elapsed);
  session.stop();
  return {
    delays: spoken.map((word) => findDelay(word, shown)),
    rewrites: countRewrites(shown),
    cpuMs: (cpuBefore + measureCpu()) / 2,
  };
}
