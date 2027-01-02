import { memo, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { splitLine, type LinePiece } from '../../domain/word-lookup';

export interface WordLineProps {
  readonly line: string;
  readonly label: string;
  /** Vị trí của từ đang mở nghĩa trong câu này. */
  readonly openStart: number | null;
  readonly onPress: (piece: LinePiece) => void;
}

const STEPS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Cả câu chỉ chiếm một lần Tab; phím mũi tên đi qua từng từ. */
export const WordLine = memo(function WordLine({ line, label, openStart, onPress }: WordLineProps): ReactElement {
  const pieces = useMemo(() => splitLine(line), [line]);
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
            lang="en"
            data-start={piece.start}
            tabIndex={piece.start === tabStop ? 0 : -1}
            aria-expanded={piece.start === openStart}
            onClick={() => {
              setTabStart(piece.start);
              onPress(piece);
            }}
            className="rounded-sm decoration-accent-ring underline-offset-2 hover:bg-accent-border/40 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring aria-expanded:bg-accent-solid aria-expanded:text-accent-on-solid aria-expanded:no-underline"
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
