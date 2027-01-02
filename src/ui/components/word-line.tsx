import { memo, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { splitJapaneseLine } from '../../domain/japanese-words';
import { splitLine, type LinePiece, type LookupLanguage } from '../../domain/word-lookup';

export interface WordLineProps {
  readonly line: string;
  readonly lang: LookupLanguage;
  readonly label: string;
  /** Từ đang mở nghĩa chiếm đoạn này của câu; một từ tiếng Nhật có thể gồm nhiều mảnh. */
  readonly openStart: number | null;
  readonly openEnd: number | null;
  readonly onPress: (piece: LinePiece) => void;
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Cả câu chỉ chiếm một lần Tab; phím mũi tên đi qua từng từ. */
export const WordLine = memo(function WordLine(props: WordLineProps): ReactElement {
  const { line, lang, label, openStart, openEnd, onPress } = props;
  const pieces = useMemo(() => (lang === 'ja' ? splitJapaneseLine(line) : splitLine(line)), [line, lang]);
  const isOpen = ({ start }: LinePiece): boolean =>
    openStart !== null && openEnd !== null && start >= openStart && start < openEnd;
  /** Chỉ bo góc ở hai đầu, để một từ gồm nhiều mảnh trông liền một khối. */
  const cornersOf = (piece: LinePiece): string => {
    if (!isOpen(piece)) return 'rounded-sm';
    const left = piece.start === openStart ? 'rounded-l-sm' : '';
    const right = piece.start + piece.text.length === openEnd ? 'rounded-r-sm' : '';
    return `${left} ${right}`;
  };
  const words = useMemo(() => pieces.filter((piece) => piece.isWord), [pieces]);
  const group = useRef<HTMLParagraphElement>(null);
  const [tabStart, setTabStart] = useState(0);
  const tabStop = words.some((word) => word.start === tabStart) ? tabStart : (words[0]?.start ?? 0);

  const handleKeyDown = (event: KeyboardEvent): void => {
    const step = STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = words[words.findIndex((word) => word.start === tabStop) + step];
    if (!next) return;
    setTabStart(next.start);
    group.current?.querySelector<HTMLElement>(`[data-start="${next.start}"]`)?.focus();
  };

  return (
    <p ref={group} role="group" aria-label={label} onKeyDown={handleKeyDown} className="m-0 text-[13px] leading-relaxed break-words text-ink-primary">
      {pieces.map((piece) =>
        piece.isWord ? (
          <button
            key={piece.start}
            type="button"
            lang={lang}
            data-start={piece.start}
            tabIndex={piece.start === tabStop ? 0 : -1}
            aria-expanded={isOpen(piece)}
            onClick={() => {
              setTabStart(piece.start);
              onPress(piece);
            }}
            className={`${cornersOf(piece)} decoration-accent-ring underline-offset-2 hover:bg-accent-border/40 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring aria-expanded:bg-accent-solid aria-expanded:text-accent-on-solid aria-expanded:no-underline`}
          >
            {piece.text}
          </button>
        ) : (
          piece.text
        ),
      )}
    </p>
  );
});
