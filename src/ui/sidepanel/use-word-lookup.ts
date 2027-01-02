import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LinePiece, LookupLanguage } from '../../domain/word-lookup';
import { WordLookup, type OpenWord } from './word-lookup';

/** Dùng rồi thì lần mở sau khỏi nhắc; ẩn ngay lúc bấm sẽ làm cả danh sách nhích lên. */
const HINT_SEEN_KEY = 'tinysub_word_hint_seen';

export interface WordLookupState {
  readonly word: OpenWord | null;
  readonly showHint: boolean;
  readonly toggle: (cueId: string, line: string, piece: LinePiece, lang: LookupLanguage) => void;
  readonly download: () => void;
  readonly close: () => void;
}

export function useWordLookup(): WordLookupState {
  const [word, setWord] = useState<OpenWord | null>(null);
  const [showHint] = useState(() => localStorage.getItem(HINT_SEEN_KEY) === null);
  const lookup = useRef<WordLookup | null>(null);

  useEffect(() => {
    const created = new WordLookup(setWord);
    lookup.current = created;
    return () => created.dispose();
  }, []);

  const isOpen = word !== null;
  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') lookup.current?.close();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  const toggle = useCallback((cueId: string, line: string, piece: LinePiece, lang: LookupLanguage): void => {
    localStorage.setItem(HINT_SEEN_KEY, '1');
    void lookup.current?.toggle(cueId, line, piece, lang);
  }, []);
  const download = useCallback((): void => void lookup.current?.download(), []);
  const close = useCallback((): void => lookup.current?.close(), []);

  return useMemo(() => ({ word, showHint, toggle, download, close }), [word, showHint, toggle, download, close]);
}
