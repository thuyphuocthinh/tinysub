/** Quyết định lúc nào hiện dòng dịch nào: câu xong ở lại đủ để đọc, chữ đã hiện ít bị viết lại. */

const HAS_CONTENT_REGEX = /[\p{L}\p{N}]/u;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;
const UNSPACED_REGEX = /[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/;

/** Chữ cuối của bản nháp hay đổi nhất khi câu dài thêm, nên giữ lại chưa hiện. */
const SPACED_DRAFT = { hidden: 2, first: 3 } as const;
const UNSPACED_DRAFT = { hidden: 4, first: 6 } as const;

const READING_CHARS_PER_SEC = 21;
const MIN_HOLD_MS = 800;
const MAX_HOLD_MS = 1_500;
/** Người nói nhanh: giữ ngắn hơn để dòng dịch không tụt lại xa dần. */
const MAX_CROWDED_HOLD_MS = 1_000;
const MAX_WAITING_LINES = 3;
const SAME_SENTENCE_RATIO = 0.5;

export interface TranslatedSentence {
  readonly id: number;
  readonly source: string;
  readonly line: string;
  /** Câu đã nói xong hoặc người nói đã ngừng: bản dịch này không còn là bản nháp. */
  readonly settled: boolean;
}

interface PacedLine {
  /** null: câu thuộc về phần đã qua, không còn nhận bản dịch mới. */
  readonly id: number | null;
  readonly source: string;
  readonly line: string;
}

interface ShownLine extends PacedLine {
  readonly shownAtMs: number;
  /** Số chữ người xem chưa kịp đọc tính từ lần đổi gần nhất. */
  readonly freshChars: number;
}

export interface PacerStep {
  readonly line: string | null;
  /** Còn câu đang chờ: gọi lại sau chừng này. */
  readonly waitMs: number | null;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(NON_CONTENT_REGEX, '');
}

function commonLength<T>(a: ArrayLike<T>, b: ArrayLike<T>): number {
  const limit = Math.min(a.length, b.length);
  let length = 0;
  while (length < limit && a[length] === b[length]) length++;
  return length;
}

function isSameSentence(sourceA: string, sourceB: string): boolean {
  const a = normalize(sourceA);
  const b = normalize(sourceB);
  return commonLength(a, b) >= SAME_SENTENCE_RATIO * Math.min(a.length, b.length);
}

/** Tiếng viết liền không có khoảng trắng nên tính theo từng chữ thay vì từng từ. */
function splitUnits(line: string): readonly string[] {
  return UNSPACED_REGEX.test(line) ? [...line] : (line.match(/\S+\s*/g) ?? []);
}

/** Hai câu đã qua đều mang số null nhưng vẫn là hai câu khác nhau. */
function hasSameId(a: PacedLine, b: PacedLine): boolean {
  return a.id !== null && a.id === b.id;
}

function agreedUnits(a: readonly string[], b: readonly string[]): number {
  return commonLength(a.map(normalize), b.map(normalize));
}

export class TranslationPacer {
  private shown: ShownLine | null = null;
  private waiting: readonly PacedLine[] = [];
  /** Bản dịch đầy đủ gần nhất, kể cả phần cuối đang được giữ lại. */
  private latest: TranslatedSentence | null = null;

  reset(): void {
    this.shown = null;
    this.waiting = [];
    this.latest = null;
  }

  offer(next: TranslatedSentence): void {
    if (!HAS_CONTENT_REGEX.test(next.line)) return;
    const previous = this.latest;
    if (previous && next.id < previous.id) this.mergeBack(next);
    else if (previous && next.id > previous.id) this.settle();

    const line = next.settled ? next.line : this.draftLine(next);
    this.latest = next;
    if (line) this.enqueue({ id: next.id, source: next.source, line });
  }

  /** Câu đang dở sẽ không dài thêm nữa: hiện nốt phần cuối đang giữ. */
  settle(): void {
    if (this.latest) this.enqueue(this.latest);
  }

  advance(nowMs: number): PacerStep {
    const [next, ...rest] = this.waiting;
    if (!next) return { line: null, waitMs: null };

    const waitMs = this.remainingHold(next, rest.length > 0, nowMs);
    if (waitMs > 0) return { line: null, waitMs };

    this.waiting = rest;
    this.show(next, nowMs);
    const following = rest[0];
    return {
      line: next.line,
      waitMs: following ? this.remainingHold(following, rest.length > 1, nowMs) : null,
    };
  }

  private show(next: PacedLine, nowMs: number): void {
    const { shown } = this;
    const kept = shown && hasSameId(shown, next) ? commonLength(shown.line, next.line) : 0;
    this.shown = { ...next, shownAtMs: nowMs, freshChars: next.line.length - kept };
  }

  private remainingHold(next: PacedLine, crowded: boolean, nowMs: number): number {
    if (!this.shown || hasSameId(this.shown, next)) return 0;
    const readMs = (this.shown.freshChars / READING_CHARS_PER_SEC) * 1_000;
    const maxMs = crowded ? MAX_CROWDED_HOLD_MS : MAX_HOLD_MS;
    const holdMs = Math.min(maxMs, Math.max(MIN_HOLD_MS, readMs));
    return Math.max(0, Math.ceil(holdMs - (nowMs - this.shown.shownAtMs)));
  }

  private enqueue(next: PacedLine): void {
    const entry: PacedLine = { id: next.id, source: next.source, line: next.line };
    const isWaiting = this.waiting.some((item) => item.id === next.id);
    if (isWaiting) {
      this.waiting = this.waiting.map((item) => (item.id === next.id ? entry : item));
      return;
    }
    if (this.shown?.id === next.id && this.shown.line === next.line) return;
    this.waiting = [...this.waiting, entry].slice(-MAX_WAITING_LINES);
  }

  /** Bộ nhận diện gộp hai câu lại làm một: số thứ tự lùi, nên khớp lại theo nội dung. */
  private mergeBack(next: TranslatedSentence): void {
    const relabel = <T extends PacedLine>(item: T): T => ({
      ...item,
      id: isSameSentence(item.source, next.source) ? next.id : null,
    });
    this.waiting = this.waiting.map(relabel).filter((item) => item.id === null);
    if (this.shown) this.shown = relabel(this.shown);
    this.latest = null;
  }

  /** Bản nháp chỉ được nối dài dòng đang hiện; muốn viết lại thì hai bản nháp liên tiếp phải khớp nhau. */
  private draftLine(next: TranslatedSentence): string {
    const units = splitUnits(next.line);
    const limits = UNSPACED_REGEX.test(next.line) ? UNSPACED_DRAFT : SPACED_DRAFT;
    const visible = units.slice(0, Math.max(0, units.length - limits.hidden));
    const join = (parts: readonly string[]): string => parts.join('').trimEnd();

    const current = this.currentUnits(next);
    if (current.length === 0) return visible.length >= limits.first ? join(visible) : '';
    if (visible.length > current.length && agreedUnits(current, visible) === current.length) {
      return join(visible);
    }
    const previous = this.latest?.id === next.id ? splitUnits(this.latest.line) : [];
    const agreed = agreedUnits(previous, units);
    return agreed > current.length ? join(units.slice(0, agreed)) : '';
  }

  private currentUnits(next: TranslatedSentence): readonly string[] {
    const own = this.waiting.find((item) => item.id === next.id) ?? this.shown;
    if (!own || own.id !== next.id) return [];
    return isSameSentence(own.source, next.source) ? splitUnits(own.line) : [];
  }
}
