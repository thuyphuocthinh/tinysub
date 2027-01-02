/** Chia câu dài thành đoạn đủ ngắn để nói nhại theo, lúc vẫn còn mốc của từng từ. */
import { joinTokens } from './caption-tokens';
import type { LinePart } from './line-part';
import type { TinyAsrWord } from './tinyasr.types';

const MAX_PART_SEC = 6;
const MIN_PART_SEC = 1.5;
/** Người nói nghỉ chừng này giữa hai từ thì cắt ở đó nghe vẫn tự nhiên. */
const PAUSE_SEC = 0.25;
/** Dấu phẩy thường là chỗ hết ý, còn nghỉ hơi có thể rơi vào giữa cụm từ. */
const PAUSE_PENALTY_SEC = 1.5;
const CLAUSE_END_REGEX = /[,;:、，；：]$/;

interface TimedToken {
  readonly token: TinyAsrWord;
  readonly startSec: number;
  readonly endSec: number;
}

/** Tiếng viết liền không có mốc từng từ nên chia giờ theo độ dài chữ. */
function timeTokens(tokens: readonly TinyAsrWord[], durationSec: number): readonly TimedToken[] {
  const timed = tokens.flatMap((token) =>
    token.start === undefined || token.end === undefined
      ? []
      : [{ token, startSec: token.start, endSec: token.end }],
  );
  if (timed.length === tokens.length) return timed;
  const totalChars = Math.max(1, tokens.reduce((sum, token) => sum + token.text.length, 0));
  let chars = 0;
  return tokens.map((token) => {
    const startSec = (chars / totalChars) * durationSec;
    chars += token.text.length;
    return { token, startSec, endSec: (chars / totalChars) * durationSec };
  });
}

function findCut(tokens: readonly TimedToken[], startSec: number, endSec: number): number {
  const middle = (startSec + endSec) / 2;
  let best = 0;
  let bestDistance = Infinity;
  tokens.forEach((current, index) => {
    const next = tokens[index + 1];
    if (!next) return;
    const isClauseEnd = CLAUSE_END_REGEX.test(current.token.text);
    const isBreak = isClauseEnd || next.startSec - current.endSec >= PAUSE_SEC;
    const longEnough =
      current.endSec - startSec >= MIN_PART_SEC && endSec - next.startSec >= MIN_PART_SEC;
    const distance = Math.abs(current.endSec - middle) + (isClauseEnd ? 0 : PAUSE_PENALTY_SEC);
    if (!isBreak || !longEnough || distance >= bestDistance) return;
    best = index + 1;
    bestDistance = distance;
  });
  return best;
}

function splitTokens(tokens: readonly TimedToken[]): readonly (readonly TimedToken[])[] {
  const startSec = tokens[0]?.startSec ?? 0;
  const endSec = tokens.at(-1)?.endSec ?? 0;
  if (endSec - startSec <= MAX_PART_SEC) return [tokens];
  const cut = findCut(tokens, startSec, endSec);
  if (cut === 0) return [tokens];
  return [...splitTokens(tokens.slice(0, cut)), ...splitTokens(tokens.slice(cut))];
}

/** Câu ngắn, hoặc không có chỗ ngắt nào hợp lý, thì trả về rỗng. */
export function splitLongLine(
  tokens: readonly TinyAsrWord[],
  durationSec: number,
): readonly LinePart[] {
  const timed = timeTokens(tokens, durationSec);
  const startSec = timed[0]?.startSec ?? 0;
  const length = (timed.at(-1)?.endSec ?? 0) - startSec;
  const pieces = splitTokens(timed);
  if (pieces.length < 2) return [];
  return pieces.map((piece) => ({
    text: joinTokens(piece.map(({ token }) => token)),
    from: ((piece[0]?.startSec ?? startSec) - startSec) / length,
    to: ((piece.at(-1)?.endSec ?? startSec) - startSec) / length,
  }));
}
