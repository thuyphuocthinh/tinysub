/** Đưa dạng chia tiếng Nhật về từ gốc: bỏ dần từng đuôi, rồi để từ điển xác nhận. */

/** Kiểu chia theo từ điển: động từ nhóm 2, nhóm 1, 来る, する, và tính từ đuôi い. */
export type Conjugation = '1' | '5' | 'k' | 's' | 'i';
/** Phần thân còn lại khi mới bỏ đuôi: thân ます, thân ない, thân て, thân で. */
type Stem = 'masu' | 'nai' | 'te' | 'de';
type Stage = Conjugation | Stem | '';

/** Bỏ `ending`, thêm `added`; chỉ dùng khi đang ở bước `from`, xong thì sang bước `to`. */
interface Rule {
  readonly ending: string;
  readonly added: string;
  readonly from: Stage;
  readonly to: Stage;
}

export interface BaseForm {
  readonly text: string;
  /** Rỗng khi chữ được giữ nguyên, chưa bỏ đuôi nào. */
  readonly conjugation: Conjugation | '';
}

const MAX_GUESSES = 400;
const GODAN_ROWS = ['わいうえお', 'かきくけこ', 'がぎぐげご', 'さしすせそ', 'たちつてと', 'なにぬねの', 'ばびぶべぼ', 'まみむめも', 'らりるれろ'];

/** Mỗi dòng: bước đang đứng, bước tiếp theo, rồi các đuôi bỏ đi. */
const ENDINGS: readonly (readonly [Stage, Stage, string])[] = [
  ['', 'masu', 'ます ました ません ませんでした ましょう まして ながら そう つつ なさい'],
  ['i', 'masu', 'たい やすい にくい'],
  ['1', 'masu', 'すぎる 始める 続ける'],
  ['5', 'masu', '出す'],
  ['i', 'nai', 'ない'],
  ['', 'nai', 'ず ずに ぬ ん'],
  ['1', 'nai', 'れる せる られる させる'],
  ['5', 'nai', 'す'],
  ['', 'te', 'て た たら たり ても ては てください ちゃ ちゃった'],
  ['1', 'te', 'ている てる てみる てくれる てあげる ておける'],
  ['5', 'te', 'てしまう ちゃう ておく とく てある ていく てく てもらう ていただく'],
  ['k', 'te', 'てくる て来る'],
  ['i', 'te', 'てほしい'],
  ['', 'de', 'で だ だら だり でも では でください じゃ じゃった'],
  ['1', 'de', 'でいる でる でみる でくれる'],
  ['5', 'de', 'でしまう じゃう でおく どく でいく でもらう'],
  ['k', 'de', 'でくる'],
];

/** Mỗi mục: bước đang đứng, kiểu chia, đuôi bỏ đi, phần thêm lại. */
const IRREGULAR: readonly (readonly [Stage, Conjugation, string, string])[] = [
  ['te', '5', '行っ', '行く'], ['te', '5', 'いっ', 'いく'], ['masu', '5', 'い', 'る'],
  ['', '1', 'れば', 'る'], ['', '1', 'よう', 'る'], ['', '1', 'ろ', 'る'],
  ['nai', 'k', '来', '来る'], ['masu', 'k', '来', '来る'], ['te', 'k', '来', '来る'], ['1', 'k', '来られる', '来る'],
  ['masu', 'k', 'き', 'くる'], ['te', 'k', 'き', 'くる'], ['nai', 'k', 'こ', 'くる'],
  ['nai', 's', 'し', 'する'], ['masu', 's', 'し', 'する'], ['te', 's', 'し', 'する'], ['nai', 's', 'せ', 'する'],
  ['', 's', 'すれば', 'する'], ['', 's', 'しよう', 'する'], ['', 's', 'しろ', 'する'],
  ['1', 's', 'される', 'する'], ['1', 's', 'させる', 'する'],
  ['1', 'i', 'すぎる', 'い'],
  // "ない" và "たい" cũng chia như tính từ: なかった, たくて.
  ...['かった', 'かったら', 'く', 'くて', 'ければ', 'さ', 'そう', 'くない', 'くなかった'].map(
    (ending) => ['', 'i', ending, 'い'] as const,
  ),
];

function buildGodanRules(): readonly Rule[] {
  const rows = GODAN_ROWS.flatMap((row): readonly Rule[] => {
    const [a = '', i = '', u = '', e = '', o = ''] = row;
    return [
      { ending: a, added: u, from: 'nai', to: '5' },
      { ending: i, added: u, from: 'masu', to: '5' },
      { ending: `${e}ば`, added: u, from: '', to: '5' },
      { ending: `${e}る`, added: u, from: '1', to: '5' },
      { ending: `${o}う`, added: u, from: '', to: '5' },
    ];
  });
  const sounds: readonly (readonly [Stem, string, string])[] = [
    ['te', 'っ', 'うつる'], ['te', 'い', 'く'], ['te', 'し', 'す'], ['de', 'い', 'ぐ'], ['de', 'ん', 'むぶぬ'],
  ];
  return [...rows, ...sounds.flatMap(([from, ending, bases]) => [...bases].map((added): Rule => ({ ending, added, from, to: '5' })))];
}

const RULES: readonly Rule[] = [
  ...ENDINGS.flatMap(([from, to, endings]) => endings.split(' ').map((ending): Rule => ({ ending, added: '', from, to }))),
  ...IRREGULAR.map(([from, to, ending, added]): Rule => ({ ending, added, from, to })),
  ...buildGodanRules(),
  // Nhóm 2 giữ nguyên thân: 食べ + ます, 食べ + ない, 食べ + て.
  ...(['masu', 'nai', 'te'] as const).map((from): Rule => ({ ending: '', added: 'る', from, to: '1' })),
  // Thân ます đứng một mình: 読み, 休み.
  { ending: '', added: '', from: '', to: 'masu' },
];

/** Gom theo chữ cuối để mỗi chữ chỉ thử vài luật thay vì cả trăm. */
const RULES_BY_LAST = new Map<string, Rule[]>();
for (const rule of RULES) {
  const last = rule.ending.at(-1) ?? '';
  const group = RULES_BY_LAST.get(last);
  if (group) group.push(rule);
  else RULES_BY_LAST.set(last, [rule]);
}

function isFinished(stage: Stage): stage is Conjugation | '' {
  return stage === '' || stage === '1' || stage === '5' || stage === 'k' || stage === 's' || stage === 'i';
}

/** Chữ chưa bỏ đuôi nào cũng có thể đang ở dạng gốc của đuôi đó: "ない" trong 分からない. */
function canApply(from: Stage, stage: Stage): boolean {
  return from === stage || (stage === '' && isFinished(from));
}

/** Chữ nguyên vẹn đứng đầu, rồi tới mọi từ gốc có thể. Phần lớn là đoán sai, phải đối chiếu với từ điển. */
export function guessBaseForms(text: string): readonly BaseForm[] {
  const found: { readonly text: string; readonly stage: Stage }[] = [{ text, stage: '' }];
  const seen = new Set([`${text}|`]);
  for (let at = 0; at < found.length && at < MAX_GUESSES; at += 1) {
    const current = found[at];
    if (!current) break;
    const rules = [...(RULES_BY_LAST.get('') ?? []), ...(RULES_BY_LAST.get(current.text.at(-1) ?? '') ?? [])];
    for (const { ending, added, from, to } of rules) {
      if (!canApply(from, current.stage) || !current.text.endsWith(ending)) continue;
      const next = current.text.slice(0, current.text.length - ending.length) + added;
      const key = `${next}|${to}`;
      if (!next || seen.has(key)) continue;
      seen.add(key);
      found.push({ text: next, stage: to });
    }
  }
  return found.flatMap(({ text: base, stage }) => (isFinished(stage) ? [{ text: base, conjugation: stage }] : []));
}
