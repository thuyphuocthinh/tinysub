/** Quyết định lúc nào hiện dòng dịch nào: câu xong ở lại đủ để đọc, chữ đã hiện ít bị viết lại. */

import { isUnspaced, splitPages, splitUnits } from './translation-pages';

const HAS_CONTENT_REGEX = /[\p{L}\p{N}]/u;
const NON_CONTENT_REGEX = /[^\p{L}\p{N}]+/gu;

/** Chữ cuối của bản nháp hay đổi nhất khi câu dài thêm, nên giữ lại chưa hiện. */
const SPACED_DRAFT = { hidden: 2, first: 3 } as const;
const UNSPACED_DRAFT = { hidden: 4, first: 6 } as const;

const READING_CHARS_PER_SEC = 21;

/** `crowded`: mức tối đa khi người nói nhanh, để dòng dịch không tụt lại xa dần. */
interface HoldLimits {
  readonly min: number;
  readonly max: number;
  readonly crowded: number;
}
const NEXT_PAGE_HOLD_MS: HoldLimits = { min: 800, max: 1_500, crowded: 1_000 };
/** Dòng gốc đã sang câu khác. Dưới 0,6 giây thì nhiều câu vừa hiện đủ đã biến mất. */
const NEXT_SENTENCE_HOLD_MS: HoldLimits = { min: 500, max: 800, crowded: 600 };

/** Tính theo trang: một câu dài có thể chiếm vài trang. */
const MAX_WAITING_LINES = 4;
const SAME_SENTENCE_RATIO = 0.5;
/** Trang người xem đã đọc cũng dừng ở đúng mấy từ này thì trang sau vẫn nối đúng ý. */
const PAGE_JOINT_UNITS = 3;

export interface TranslatedSentence {
  readonly id: number;
  readonly source: string;
  readonly line: string;
  /** Câu đã nói xong hoặc người nói đã ngừng: bản dịch này không còn là bản nháp. */
  readonly settled: boolean;
}

interface SentenceLine {
  /** null: câu thuộc về phần đã qua, không còn nhận bản dịch mới. */
  readonly id: number | null;
  readonly source: string;
  readonly line: string;
}

interface PacedLine extends SentenceLine {
  /** Trang thứ mấy của câu; `line` chỉ chứa chữ của trang này. */
  readonly page: number;
}

interface ShownLine extends PacedLine {
  readonly shownAtMs: number;
  /** Số chữ người xem chưa kịp đọc tính từ lần đổi gần nhất. */
  readonly freshChars: number;
  /** Chữ cuối cùng người xem thấy ở từng trang của câu này, tính tới trang đang hiện. */
  readonly seenPages: readonly string[];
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

/** Hai câu đã qua đều mang số null nhưng vẫn là hai câu khác nhau. */
function isSamePage(a: PacedLine, b: PacedLine): boolean {
  return a.id !== null && a.id === b.id && a.page === b.page;
}

function agreedUnits(a: readonly string[], b: readonly string[]): number {
  return commonLength(a.map(normalize), b.map(normalize));
}

function keepsJoint(seen: string | undefined, page: string): boolean {
  const ending = splitUnits(page).slice(-PAGE_JOINT_UNITS).join('');
  return normalize(seen ?? '').endsWith(normalize(ending));
}

export class TranslationPacer {
  private shown: ShownLine | null = null;
  private waiting: readonly PacedLine[] = [];
  /** Bản dịch đầy đủ gần nhất, kể cả phần cuối đang được giữ lại. */
  private latest: TranslatedSentence | null = null;
  /** Toàn bộ phần đã cho hiện của câu gần nhất, gộp mọi trang. */
  private visible: SentenceLine | null = null;

  /** Lời gốc của dòng đang hiện. */
  get shownSource(): string {
    return this.shown?.source ?? '';
  }

  reset(): void {
    this.shown = null;
    this.waiting = [];
    this.latest = null;
    this.visible = null;
  }

  offer(next: TranslatedSentence): void {
    if (!HAS_CONTENT_REGEX.test(next.line)) return;
    const previous = this.latest;
    if (previous && next.id < previous.id) this.mergeBack(next);
    else if (previous && next.id > previous.id) this.settle();

    const line = next.settled ? next.line : this.draftLine(next);
    this.latest = next;
    if (line) this.reveal({ ...next, line });
  }

  /** Câu đang dở sẽ không dài thêm nữa: hiện nốt phần cuối đang giữ. */
  settle(): void {
    if (this.latest) this.reveal({ ...this.latest, settled: true });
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
    const kept = shown && isSamePage(shown, next) ? commonLength(shown.line, next.line) : 0;
    const isSameLine = shown !== null && shown.id !== null && shown.id === next.id;
    const seenPages = isSameLine ? shown.seenPages.slice(0, next.page) : [];
    this.shown = {
      ...next,
      shownAtMs: nowMs,
      freshChars: next.line.length - kept,
      seenPages: [...seenPages, next.line],
    };
  }

  private remainingHold(next: PacedLine, crowded: boolean, nowMs: number): number {
    const { shown } = this;
    if (!shown || isSamePage(shown, next)) return 0;
    const isNextPage = shown.id !== null && shown.id === next.id;
    const limits = isNextPage ? NEXT_PAGE_HOLD_MS : NEXT_SENTENCE_HOLD_MS;
    const readMs = (shown.freshChars / READING_CHARS_PER_SEC) * 1_000;
    const holdMs = Math.min(crowded ? limits.crowded : limits.max, Math.max(limits.min, readMs));
    return Math.max(0, Math.ceil(holdMs - (nowMs - shown.shownAtMs)));
  }

  /** Chia câu thành trang rồi xếp hàng, bỏ qua các trang người xem đã đọc xong. */
  private reveal({ id, source, line, settled }: TranslatedSentence): void {
    this.visible = { id, source, line };
    const pages = splitPages(line, settled);
    const firstPage = this.firstUnreadPage(id, pages, settled);
    const entries = pages
      .map((text, page): PacedLine => ({ id, source, line: text, page }))
      .filter(({ page }) => page >= firstPage);

    const place = this.waiting.findIndex((item) => item.id === id);
    const others = this.waiting.filter((item) => item.id !== id);
    const at = place < 0 ? others.length : place;
    this.waiting = [...others.slice(0, at), ...entries, ...others.slice(at)].slice(-MAX_WAITING_LINES);
  }

  /** Trang đang hiện đã đủ chữ thì không chiếu lại; bản cuối viết lại chỗ nối thì quay về trang đó. */
  private firstUnreadPage(id: number, pages: readonly string[], settled: boolean): number {
    const { shown } = this;
    if (!shown || shown.id !== id) return 0;
    const page = Math.min(shown.page, pages.length - 1);
    const broken = pages.slice(0, page).findIndex((text, at) => !keepsJoint(shown.seenPages[at], text));
    if (settled && broken >= 0) return broken;
    return shown.line.startsWith(pages[page] ?? '') && shown.page === page ? page + 1 : page;
  }

  /** Bộ nhận diện gộp hai câu lại làm một: số thứ tự lùi, nên khớp lại theo nội dung. */
  private mergeBack(next: TranslatedSentence): void {
    const relabel = <T extends SentenceLine>(item: T): T => ({
      ...item,
      id: isSameSentence(item.source, next.source) ? next.id : null,
    });
    this.waiting = this.waiting.map(relabel).filter((item) => item.id === null);
    if (this.shown) this.shown = relabel(this.shown);
    if (this.visible) this.visible = relabel(this.visible);
    this.latest = null;
  }

  /** Bản nháp chỉ được nối dài dòng đang hiện; muốn viết lại thì hai bản nháp liên tiếp phải khớp nhau. */
  private draftLine(next: TranslatedSentence): string {
    const units = splitUnits(next.line);
    const limits = isUnspaced(next.line) ? UNSPACED_DRAFT : SPACED_DRAFT;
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
    const { visible } = this;
    if (!visible || visible.id !== next.id) return [];
    return isSameSentence(visible.source, next.source) ? splitUnits(visible.line) : [];
  }
}
