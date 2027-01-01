/** So hai đoạn lời có phải cùng một chỗ không, dù bộ nhận diện đã sửa vài từ giữa hai lần. */

const WIDE_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u9fff]/;
const HANGUL_REGEX = /[\uac00-\ud7af]/;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;

function normalize(text: string): string {
  return text.toLowerCase().replace(NON_CONTENT_REGEX, '');
}

/** Số chữ liền nhau đủ để chắc hai đoạn là cùng một chỗ chứ không chỉ trùng vài từ hay gặp. */
function matchLength(text: string): number {
  if (WIDE_CHAR_REGEX.test(text)) return 4;
  return HANGUL_REGEX.test(text) ? 5 : 11;
}

/** Phần của `text` tìm thấy trong `within`, từ 0 tới 1; null khi một bên không có chữ nào. */
export function getOverlapRatio(text: string, within: string): number | null {
  const needle = normalize(text);
  const haystack = normalize(within);
  if (!needle || !haystack) return null;
  const size = Math.min(matchLength(needle), needle.length, haystack.length);
  const positions = needle.length - size + 1;
  let found = 0;
  for (let at = 0; at < positions; at++) {
    if (haystack.includes(needle.slice(at, at + size))) found++;
  }
  return found / positions;
}
