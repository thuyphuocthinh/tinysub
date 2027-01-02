import { pickJapaneseWord, planWordSearch, type JapaneseRef, type RefTable } from '../domain/japanese-words';
import type { LinePiece, WordEntry } from '../domain/word-lookup';

/** Dạng lưu trong gói từ điển; tên trường ngắn vì lặp lại hàng trăm nghìn lần. */
interface PackedEntry {
  readonly k?: readonly string[];
  readonly r: readonly string[];
  readonly s: readonly (readonly [kind: string, glosses: readonly string[]])[];
  /** Từ thường viết bằng kana. */
  readonly u?: 1;
}

type PackedRef = readonly [score: number, conjugations: string, counter: number, index: number, shard?: number];

interface Shard {
  readonly e: readonly PackedEntry[];
  readonly x: Readonly<Record<string, readonly PackedRef[]>>;
}

export interface JapaneseLookup {
  /** Cả từ, kể cả phần đuôi chia, dù chỉ bấm vào một mảnh. */
  readonly piece: LinePiece;
  readonly entry: WordEntry | null;
}

/** Phải khớp với `SHARD_COUNT` trong scripts/build-japanese-dictionary.mjs. */
const SHARD_COUNT = 128;
/** Cũng khớp với script đó. */
const ATTACHED_FLAG = 4;
const KANA = /^[\p{sc=Hiragana}\p{sc=Katakana}ー]+$/u;
const shards = new Map<number, Promise<Shard>>();

const shardOf = (text: string): number => (text.codePointAt(0) ?? 0) % SHARD_COUNT;

async function fetchShard(number: number): Promise<Shard> {
  const response = await fetch(chrome.runtime.getURL(`dictionary/ja-en/${number}.json.gz`));
  if (!response.ok || !response.body) throw new Error(`Dictionary ja-en/${number}: HTTP ${response.status}`);
  return (await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()) as Shard;
}

function readShard(number: number): Promise<Shard> {
  const known = shards.get(number);
  if (known) return known;
  const loading = fetchShard(number);
  shards.set(number, loading);
  loading.catch(() => shards.delete(number));
  return loading;
}

function unpackRef([score, conjugations, counter, index, shard]: PackedRef, home: number): JapaneseRef {
  return { score, conjugations, afterNumber: counter % ATTACHED_FLAG, isAttached: counter >= ATTACHED_FLAG, index, shard: shard ?? home };
}

async function readRefs(terms: ReadonlySet<string>): Promise<RefTable> {
  const numbers = [...new Set([...terms].map(shardOf))];
  const loaded = new Map(await Promise.all(numbers.map(async (number) => [number, await readShard(number)] as const)));
  const table = new Map<string, readonly JapaneseRef[]>();
  for (const term of terms) {
    const number = shardOf(term);
    const index = loaded.get(number)?.x;
    if (index && Object.hasOwn(index, term)) table.set(term, (index[term] ?? []).map((ref) => unpackRef(ref, number)));
  }
  return table;
}

/** Từ thường viết chữ Hán mà nghe ra kana thì vẫn hiện chữ Hán. */
function toWordEntry({ k, r, s, u }: PackedEntry, base: string): WordEntry {
  const written = k?.includes(base) || !k || u ? base : (k[0] ?? base);
  const reading = KANA.test(written) ? '' : (r[0] ?? '');
  const senses = s.map(([pos, glosses]) => ({ pos, gloss: glosses.join('; ') }));
  return { headword: written, senses, ...(reading && { reading }) };
}

export async function lookUpJapanese(line: string, pressed: LinePiece): Promise<JapaneseLookup> {
  const search = planWordSearch(line, pressed.start);
  const found = search && pickJapaneseWord(search, await readRefs(search.terms));
  if (!found?.match) return { piece: found?.piece ?? pressed, entry: null };
  const { base, ref } = found.match;
  const packed = (await readShard(ref.shard)).e[ref.index];
  return { piece: found.piece, entry: packed ? toWordEntry(packed, base) : null };
}
