import { buildPrintableSheet, escapeHtml } from './printable-sheet';
import { getSpokenText, listMeanings, splitAtWord, type SavedWord, type WordExample } from './saved-words';
import { formatDisplayTimestamp } from './subtitle-exporter';
import type { LookupLanguage } from './word-lookup';

export interface SavedWordLabels {
  readonly title: string;
  readonly count: string;
  readonly word: string;
  readonly reading: string;
  readonly meaning: string;
  readonly dictionary: string;
  readonly line: string;
  readonly translation: string;
  readonly video: string;
  readonly source: (dictionaries: string) => string;
}

const CREDITS: Readonly<Record<LookupLanguage, string>> = {
  en: 'Wiktionary, CC BY-SA 4.0',
  ja: 'JMdict (EDRDG, edrdg.org), CC BY-SA 4.0',
};
const ANKI_VOICES: Readonly<Record<LookupLanguage, string>> = { en: 'en_US', ja: 'ja_JP' };

/** Excel chỉ đọc đúng tiếng Việt khi tệp mở đầu bằng dấu này. */
const BYTE_ORDER_MARK = '\uFEFF';
/** Ô mở đầu bằng các dấu này bị Excel coi là công thức và chạy nó. */
const FORMULA_START = /^[=+\-@\t\r]/;
/** Anki tự tạo bộ thẻ này khi nhập. */
const ANKI_DECK = 'TinySub';
const STYLES = `
th:first-child { width: 20%; }
th:nth-child(2) { width: 32%; }
td:first-child { font-weight: 700; }
.reading { color: #0f766e; font-size: 14px; font-weight: 500; }
ul { margin: 4px 0 0; padding-left: 18px; color: #52525b; font-size: 14px; }
.example + .example { margin-top: 10px; }
.translation { color: #0f766e; }
.from { color: #52525b; font-size: 13px; }
.note { margin-top: 20px; font-size: 13px; }
`;

/** Chỉ ghi nguồn của những tiếng có trong danh sách. */
function listCredits(words: readonly SavedWord[]): string {
  return [...new Set(words.map(({ lang }) => CREDITS[lang]))].join('; ');
}

function describeSource({ title, startSec }: WordExample): string {
  return [title, formatDisplayTimestamp(startSec)].filter(Boolean).join(' · ');
}

function buildExample(example: WordExample, lang: LookupLanguage): string {
  const [before, word, after] = splitAtWord(example);
  const line = `${escapeHtml(before)}${word && `<b>${escapeHtml(word)}</b>`}${escapeHtml(after)}`;
  const translation = example.translation && `<div class="translation">${escapeHtml(example.translation)}</div>`;
  return `<div class="example"><div lang="${lang}">${line}</div>${translation}<div class="from">${escapeHtml(describeSource(example))}</div></div>`;
}

function buildRow(word: SavedWord): string {
  const senses = word.senses.map((sense) => `<li>${escapeHtml(sense)}</li>`).join('');
  const meanings = `${escapeHtml(listMeanings(word).join('; '))}${senses && `<ul>${senses}</ul>`}`;
  const reading = word.reading && `<div class="reading">${escapeHtml(word.reading)}</div>`;
  const cells = [
    `<div lang="${word.lang}">${escapeHtml(word.headword)}${reading}</div>`,
    meanings,
    word.examples.map((example) => buildExample(example, word.lang)).join(''),
  ];
  return `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
}

export function exportWordsToSheet(words: readonly SavedWord[], locale: string, labels: SavedWordLabels): string {
  return buildPrintableSheet({
    title: labels.title,
    locale,
    summary: labels.count,
    columns: [labels.word, labels.meaning, labels.line],
    rows: words.map(buildRow),
    styles: STYLES,
    note: labels.source(listCredits(words)),
  });
}

function buildCsvCell(text: string): string {
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Mỗi từ một dòng để thành một thẻ học; nhiều câu thì nằm chung một ô, mỗi câu một hàng. */
export function exportWordsToCsv(words: readonly SavedWord[], labels: SavedWordLabels): string {
  // Danh sách toàn tiếng Anh thì không thêm một cột trống.
  const hasReading = words.some(({ reading }) => reading !== '');
  const dictionary = `${labels.dictionary}: ${listCredits(words)}`;
  const readingLabel = hasReading ? [labels.reading] : [];
  const header = [labels.word, ...readingLabel, labels.meaning, labels.line, labels.translation, dictionary, labels.video];
  const rows = words.map((word) => [
    word.headword,
    ...(hasReading ? [word.reading] : []),
    listMeanings(word).join('; '),
    word.examples.map(({ line }) => line).join('\n'),
    word.examples.map(({ translation }) => translation).filter(Boolean).join('\n'),
    word.senses.join('\n'),
    word.examples.map(describeSource).join('\n'),
  ]);
  return BYTE_ORDER_MARK + [header, ...rows].map((row) => `${row.map(buildCsvCell).join(',')}\r\n`).join('');
}

/**
 * Anki đọc từ bằng giọng của máy khi gặp thẻ này, người dùng không phải sửa mẫu thẻ. Anki nhận ra thẻ trùng
 * bằng chính dòng này: đổi cách ghi thì từ đã nhập từ trước sẽ thành thẻ thứ hai.
 */
function buildAnkiFront(word: SavedWord): string {
  return `${escapeHtml(word.headword)} [anki:tts lang=${ANKI_VOICES[word.lang]}]${escapeHtml(getSpokenText(word))}[/anki:tts]`;
}

function buildAnkiBack(word: SavedWord): string {
  const meanings = escapeHtml(listMeanings(word).join('; '));
  const senses = word.senses.length > 0 && `<small>${word.senses.map(escapeHtml).join('<br>')}<br><i>${escapeHtml(CREDITS[word.lang])}</i></small>`;
  const examples = word.examples.map((example) => {
    const [before, marked, after] = splitAtWord(example);
    const line = `${escapeHtml(before)}${marked && `<b>${escapeHtml(marked)}</b>`}${escapeHtml(after)}`;
    return [line, example.translation && `<i>${escapeHtml(example.translation)}</i>`].filter(Boolean).join('<br>');
  });
  return [escapeHtml(word.reading), meanings && `<b>${meanings}</b>`, ...examples, senses].filter(Boolean).join('<br><br>');
}

/**
 * Nhập vào Anki là dùng được: mặt trước là từ, mặt sau là nghĩa và câu.
 * Không ghi dòng `#columns`: có nó thì Anki ghép cột theo tên và bỏ trống mặt sau.
 */
export function exportWordsToAnki(words: readonly SavedWord[]): string {
  const headers = ['#separator:Tab', '#html:true', '#deck column:3'];
  const rows = words.map((word) =>
    [buildAnkiFront(word), buildAnkiBack(word), ANKI_DECK].map((cell) => `"${cell.replaceAll('"', '""')}"`).join('\t'),
  );
  return `${[...headers, ...rows].join('\n')}\n`;
}
