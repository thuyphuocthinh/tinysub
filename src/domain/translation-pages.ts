/** Chia bản dịch dài thành từng trang vừa 2 dòng phụ đề, để câu gốc được dịch trọn vẹn. */

/** Tiếng viết liền không có khoảng trắng nên tính theo từng chữ thay vì từng từ. */
const UNSPACED_REGEX = /[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/;
const CLAUSE_END_REGEX = /[,;:.!?、，；：。！？…]["'”’」』）)]*\s*$/;

const SPACED_PAGE = { maxChars: 130, minLastUnits: 4 } as const;
const UNSPACED_PAGE = { maxChars: 44, minLastUnits: 6 } as const;
const MIN_CLAUSE_FILL = 0.4;

export function isUnspaced(line: string): boolean {
  return UNSPACED_REGEX.test(line);
}

/** Ghép các mảnh lại thì được đúng dòng ban đầu. */
export function splitUnits(line: string): readonly string[] {
  return isUnspaced(line) ? [...line] : (line.match(/\S+\s*/g) ?? []);
}

/** Trang bắt đầu ở `start` kết thúc ở đâu: ưu tiên dấu ngắt vế cuối cùng còn vừa trang. */
function findPageEnd(units: readonly string[], start: number, maxChars: number): number {
  let length = 0;
  let clauseEnd = -1;
  for (let at = start; at < units.length; at++) {
    const unit = units[at] ?? '';
    length += unit.length;
    if (length - (unit.length - unit.trimEnd().length) > maxChars) {
      return clauseEnd > 0 ? clauseEnd : Math.max(start + 1, at);
    }
    if (CLAUSE_END_REGEX.test(unit) && length >= maxChars * MIN_CLAUSE_FILL) clauseEnd = at + 1;
  }
  return units.length;
}

/**
 * Chỗ ngắt chỉ phụ thuộc phần chữ phía trước, nên câu dài thêm thì các trang đã hiện không đổi.
 * `settled`: câu đã xong, vài từ lẻ ở trang cuối được san lại với trang trước.
 */
export function splitPages(line: string, settled: boolean): readonly string[] {
  const units = splitUnits(line);
  const { maxChars, minLastUnits } = isUnspaced(line) ? UNSPACED_PAGE : SPACED_PAGE;
  const starts: number[] = [];
  for (let start = 0; start < units.length; start = findPageEnd(units, start, maxChars)) {
    starts.push(start);
  }

  const last = starts.at(-1) ?? 0;
  if (starts.length > 1 && units.length - last < minLastUnits) {
    starts.pop();
    const previous = starts.at(-1) ?? 0;
    if (settled) starts.push(Math.ceil((previous + units.length) / 2));
    else return toPages(units.slice(0, last), starts);
  }
  return toPages(units, starts);
}

function toPages(units: readonly string[], starts: readonly number[]): readonly string[] {
  return starts.map((start, i) => units.slice(start, starts[i + 1]).join('').trim());
}
