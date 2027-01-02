import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { placePopup } from '../lib/popup-placement';

function findWord(popup: HTMLElement | null, start: number): HTMLElement | null {
  return popup?.closest('article')?.querySelector<HTMLElement>(`[data-start="${start}"]`) ?? null;
}

/** Canh ngang theo từ, nhưng né cả câu gốc lẫn dòng dịch để vẫn đọc được câu. */
function measureAnchor(word: HTMLElement): Parameters<typeof placePopup>[0] {
  const { left, width } = word.getBoundingClientRect();
  const line = word.closest('[role="group"]') ?? word;
  const translation = line.nextElementSibling ?? line;
  return { left, width, top: line.getBoundingClientRect().top, bottom: translation.getBoundingClientRect().bottom };
}

function moveToWord(popup: HTMLElement | null, start: number): void {
  const word = findWord(popup, start);
  if (!popup || !word) return;
  const place = placePopup(measureAnchor(word), { width: window.innerWidth, height: window.innerHeight });
  popup.style.left = `${place.left}px`;
  popup.style.width = `${place.width}px`;
  popup.style.maxHeight = `${place.maxHeight}px`;
  popup.style.top = place.side === 'below' ? `${place.offset}px` : 'auto';
  popup.style.bottom = place.side === 'above' ? `${place.offset}px` : 'auto';
}

/** Giữ khung nghĩa nổi cạnh từ đang tra, và đóng khi bấm ra ngoài hoặc cuộn từ đó khuất đi. */
export function useWordPopup(start: number, onClose: () => void): RefObject<HTMLDivElement | null> {
  const popup = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = popup.current;
    box?.showPopover();
    return () => {
      // Đang đứng trong khung mà đóng thì trả con trỏ bàn phím về từ vừa tra.
      if (box?.contains(document.activeElement)) findWord(box, start)?.focus({ preventScroll: true });
      if (box?.matches(':popover-open')) box.hidePopover();
    };
  }, [start]);

  // Chạy sau mỗi lần vẽ: câu phía trên dài ra thì từ cũng dời chỗ.
  useLayoutEffect(() => moveToWord(popup.current, start));

  useEffect(() => {
    const follow = (): void => moveToWord(popup.current, start);
    const closeOutside = ({ target }: PointerEvent): void => {
      if (!(target instanceof Element)) return;
      // Bấm vào một từ thì để chính từ đó lo việc đóng hay đổi.
      if (!popup.current?.contains(target) && !target.closest('[data-start]')) onClose();
    };
    const word = findWord(popup.current, start);
    const watcher = new IntersectionObserver(([seen]) => {
      if (seen && !seen.isIntersecting) onClose();
    });
    if (word) watcher.observe(word);
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    window.addEventListener('pointerdown', closeOutside);
    return () => {
      watcher.disconnect();
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
      window.removeEventListener('pointerdown', closeOutside);
    };
  }, [start, onClose]);

  return popup;
}
