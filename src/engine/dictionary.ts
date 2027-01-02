import { guessHeadwords, putVerbsFirst, type DictionaryEntry, type SenseGroup, type WordEntry } from '../domain/word-lookup';

type Shard = Readonly<Record<string, DictionaryEntry>>;

const shards = new Map<string, Promise<Shard>>();

async function fetchShard(letter: string): Promise<Shard> {
  const response = await fetch(chrome.runtime.getURL(`dictionary/en-vi/${letter}.json.gz`));
  if (!response.ok || !response.body) throw new Error(`Dictionary ${letter}: HTTP ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream('gzip'));
  return (await new Response(unpacked).json()) as Shard;
}

/** Mỗi chữ cái đầu một tệp: chỉ đọc phần cần tra rồi giữ lại. */
function readShard(letter: string): Promise<Shard> {
  const known = shards.get(letter);
  if (known) return known;
  const loading = fetchShard(letter);
  shards.set(letter, loading);
  loading.catch(() => shards.delete(letter));
  return loading;
}

async function readEntry(word: string): Promise<DictionaryEntry | null> {
  const letter = word.charAt(0);
  if (!/^[a-z]$/.test(letter)) return null;
  const shard = await readShard(letter);
  return Object.hasOwn(shard, word) ? (shard[word] ?? null) : null;
}

function toWordEntry(headword: string, groups: readonly SenseGroup[]): WordEntry {
  return { headword, senses: groups.flatMap(([pos, glosses]) => glosses.map((gloss) => ({ pos, gloss }))) };
}

/** Từ gốc đứng trước nghĩa riêng của dạng chia: "left" trong phim thường là "leave". */
async function readMeanings(word: string): Promise<WordEntry | null> {
  const entry = await readEntry(word);
  if (!entry) return null;
  const own = entry.s ?? [];
  if (own.length > 0 && !entry.b) return toWordEntry(word, own);
  const base = entry.b?.[0];
  const baseGroups = base ? ((await readEntry(base))?.s ?? []) : [];
  if (!base || baseGroups.length === 0) return own.length > 0 ? toWordEntry(word, own) : null;
  return toWordEntry(base, [...putVerbsFirst(word, baseGroups), ...own]);
}

export async function lookUpDictionary(word: string): Promise<WordEntry | null> {
  const { exact, stems } = guessHeadwords(word);
  for (const guess of exact) {
    const found = await readMeanings(guess);
    if (found) return found;
  }
  for (const stem of stems) {
    const groups = (await readEntry(stem))?.s;
    if (groups) return toWordEntry(stem, putVerbsFirst(word, groups));
  }
  return null;
}
