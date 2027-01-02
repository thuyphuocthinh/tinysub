/**
 * Tạo gói từ điển Anh - Việt trong `public/dictionary/en-vi/`, mỗi chữ cái đầu một tệp nén.
 * Chỉ chạy tay khi muốn cập nhật từ điển: node scripts/build-dictionary.mjs <raw-wiktextract-data.jsonl.gz>
 * Dữ liệu: https://kaikki.org/viwiktionary/rawdata.html, trích từ Wiktionary tiếng Việt (CC BY-SA 4.0).
 */
import { createReadStream, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createGunzip, gzipSync } from 'node:zlib';

const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/dictionary/en-vi');
const MAX_SENSES = 8;
const HEADWORD = /^[a-z][a-z' -]*$/i;
/** Mục chỉ nói "đây là dạng chia của từ kia" thì lưu từ gốc thay vì lưu câu đó. */
const INFLECTION =
  /(Số nhiều|[Đđ]ộng từ chia|[Qq]uá khứ|[Pp]hân từ|số ít|[Ss]o sánh (?:hơn|nhất)|[Dd]ạng [^;]*) (?:[^;]* )?(?:của|for|of) ([a-z'-]+)/;
/** Dạng quá khứ bất quy tắc mà dữ liệu gốc hay thiếu. Chỉ dùng cho từ chưa có mục riêng. */
const IRREGULAR =
  'arise:arose,arisen awake:awoke,awoken be:am,is,are,was,were,been bear:bore,borne,born beat:beaten become:became begin:began,begun bend:bent bind:bound bite:bit,bitten bleed:bled blow:blew,blown break:broke,broken breed:bred bring:brought build:built burn:burnt buy:bought catch:caught choose:chose,chosen cling:clung come:came creep:crept deal:dealt dig:dug do:does,did,done draw:drew,drawn dream:dreamt drink:drank,drunk drive:drove,driven eat:ate,eaten fall:fell,fallen feed:fed feel:felt fight:fought find:found flee:fled fling:flung fly:flew,flown forbid:forbade,forbidden forget:forgot,forgotten forgive:forgave,forgiven freeze:froze,frozen get:got,gotten give:gave,given go:goes,went,gone grind:ground grow:grew,grown hang:hung have:has,had hear:heard hide:hid,hidden hold:held keep:kept kneel:knelt know:knew,known lay:laid lead:led lean:leant leap:leapt learn:learnt leave:left lend:lent lie:lay,lain light:lit lose:lost make:made mean:meant meet:met pay:paid ride:rode,ridden ring:rang,rung rise:rose,risen run:ran say:said see:saw,seen seek:sought sell:sold send:sent sew:sewn shake:shook,shaken shine:shone shoot:shot show:shown shrink:shrank,shrunk sing:sang,sung sink:sank,sunk sit:sat sleep:slept slide:slid smell:smelt speak:spoke,spoken speed:sped spend:spent spill:spilt spin:spun spit:spat spring:sprang,sprung stand:stood steal:stole,stolen stick:stuck sting:stung stink:stank,stunk strike:struck,stricken strive:strove,striven swear:swore,sworn sweep:swept swim:swam,swum swing:swung take:took,taken teach:taught tear:tore,torn tell:told think:thought throw:threw,thrown tread:trod,trodden understand:understood wake:woke,woken wear:wore,worn weave:wove,woven weep:wept win:won wind:wound withdraw:withdrew,withdrawn write:wrote,written foot:feet tooth:teeth man:men woman:women mouse:mice person:people';

/** Sửa phần đầu hỏng do cách đánh dấu của trang gốc, ví dụ "; (đùa cợt) tài liệu này" hay ") cộng". */
function cleanGloss(gloss) {
  const text = gloss.replace(/\[\[\|\]\]/g, '').replace(/\(nghĩa đen\) & \(nghĩa bóng\)+/g, '(nghĩa đen và nghĩa bóng)').replace(/\s+/g, ' ').replace(/^[\s;,.)+]+/, '').replace(/^up, together\)\s*/, '').replace(/\s+([,.;)])/g, '$1');
  return text.replace(/\(+\((.+?)\)\)*/g, '($1)').trim();
}

const createEntry = () => ({ groups: [], capitalised: [], bases: new Set() });

function readEntry(raw, entries) {
  const key = raw.word.toLowerCase();
  const entry = entries.get(key) ?? createEntry();
  const glosses = [];
  for (const sense of raw.senses ?? []) {
    for (const { word } of sense.form_of ?? []) if (word) entry.bases.add(word.toLowerCase());
    const gloss = cleanGloss(sense.glosses?.at(-1) ?? '');
    const base = INFLECTION.exec(gloss)?.[2];
    if (base) entry.bases.add(base.toLowerCase());
    else if (gloss && !sense.form_of) glosses.push(gloss);
  }
  // "WIN" (viết tắt) và "win" chung một mục: từ viết thường đứng trước.
  const group = [raw.pos ?? 'unknown', glosses];
  if (glosses.length > 0) (raw.word === key ? entry.groups : entry.capitalised).push(group);
  entry.bases.delete(key);
  if (entry.groups.length + entry.capitalised.length + entry.bases.size > 0) entries.set(key, entry);
  for (const { form } of raw.forms ?? []) {
    const inflected = form?.toLowerCase();
    if (!inflected || inflected === key || !HEADWORD.test(inflected)) continue;
    const target = entries.get(inflected) ?? createEntry();
    target.bases.add(key);
    entries.set(inflected, target);
  }
}

/** Nhiều loại từ thì mỗi loại đều được giữ vài nghĩa, không để danh từ chiếm hết chỗ của động từ. */
function pickSenses(groups) {
  const merged = new Map();
  for (const [pos, glosses] of groups) merged.set(pos, [...new Set([...(merged.get(pos) ?? []), ...glosses])]);
  const kept = new Map([...merged.keys()].map((pos) => [pos, []]));
  for (let round = 0, count = 0; count < MAX_SENSES; round += 1) {
    const before = count;
    for (const [pos, glosses] of merged) {
      if (round < glosses.length && count < MAX_SENSES) {
        kept.get(pos).push(glosses[round]);
        count += 1;
      }
    }
    if (count === before) break;
  }
  return [...kept].filter(([, glosses]) => glosses.length > 0);
}

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error('Cần đường dẫn tới raw-wiktextract-data.jsonl.gz');
  const entries = new Map();
  for await (const line of createInterface({ input: createReadStream(source).pipe(createGunzip()) })) {
    const raw = JSON.parse(line);
    if (raw.lang_code === 'en' && raw.word && HEADWORD.test(raw.word)) readEntry(raw, entries);
  }
  for (const [base, forms] of IRREGULAR.split(' ').map((item) => item.split(':'))) {
    for (const form of forms.split(',')) {
      const entry = entries.get(form) ?? createEntry();
      entry.bases.add(base);
      entries.set(form, entry);
    }
  }

  const shards = new Map();
  for (const [word, { groups, capitalised, bases }] of [...entries].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const known = [...bases].filter((base) => entries.get(base)?.groups.length > 0);
    const senses = pickSenses([...groups, ...capitalised]);
    if (senses.length === 0 && known.length === 0) continue;
    const shard = shards.get(word[0]) ?? {};
    shard[word] = { ...(senses.length > 0 && { s: senses }), ...(known.length > 0 && { b: known }) };
    shards.set(word[0], shard);
  }

  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  let bytes = 0;
  for (const [letter, shard] of shards) {
    const packed = gzipSync(JSON.stringify(shard), { level: 9 });
    bytes += packed.length;
    writeFileSync(path.join(OUT_DIR, `${letter}.json.gz`), packed);
  }
  const count = [...shards.values()].reduce((sum, shard) => sum + Object.keys(shard).length, 0);
  process.stdout.write(`${count} mục, ${(bytes / 1e6).toFixed(2)} MB, ${shards.size} tệp\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
