import { useCallback, useEffect, useState } from 'react';
import { toPermissionPattern } from '../../domain/embedded-player';
import type { RuntimeMessage } from '../../domain/tinyasr.types';

const CHECK_MS = 4_000;
const LATER_STORAGE_KEY = 'tinysub_player_later';

export interface PlayerAccess {
  /** Trang cần xin phép; `null` là không có gì để hỏi. */
  readonly origin: string | null;
  readonly allow: () => void;
  readonly later: () => void;
}

async function readPostponed(): Promise<readonly string[]> {
  const stored = await chrome.storage.session.get(LATER_STORAGE_KEY);
  const list: unknown = stored[LATER_STORAGE_KEY];
  return Array.isArray(list) ? list.filter((item) => typeof item === 'string') : [];
}

async function findOriginToAsk(tabId: number): Promise<string | null> {
  const message: RuntimeMessage = { target: 'background', type: 'FIND_BLOCKED_PLAYER', tabId };
  const reply = (await chrome.runtime.sendMessage(message)) as { readonly origin?: string | null };
  if (!reply.origin) return null;
  return (await readPostponed()).includes(reply.origin) ? null : reply.origin;
}

/** Chỉ tìm khi phụ đề đang chạy. */
export function usePlayerAccess(tabId: number | null, listening: boolean): PlayerAccess {
  const [origin, setOrigin] = useState<string | null>(null);

  useEffect(() => {
    if (tabId === null || !listening) return undefined;
    let disposed = false;
    const check = (): void => {
      findOriginToAsk(tabId)
        .then((found) => {
          if (!disposed) setOrigin(found);
        })
        .catch((error: unknown) => console.warn('[TinySub sidepanel] Player check skipped:', error));
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      setOrigin(null);
    };
  }, [tabId, listening]);

  const later = useCallback((): void => {
    if (!origin) return;
    setOrigin(null);
    void readPostponed().then((list) =>
      chrome.storage.session.set({ [LATER_STORAGE_KEY]: [...list, origin] }),
    );
  }, [origin]);

  const allow = useCallback((): void => {
    if (!origin) return;
    // Phải gọi ngay trong lúc bấm, Chrome mới cho hiện hộp hỏi.
    chrome.permissions
      .request({ origins: [toPermissionPattern(origin)] })
      .then((granted) => {
        if (!granted || tabId === null) later();
        // Hỏi lại ngay để nối vào trình phát; khung lồng hai lớp có thể còn một trang nữa.
        else void findOriginToAsk(tabId).then(setOrigin);
      })
      .catch((error: unknown) => console.warn('[TinySub sidepanel] Permission request failed:', error));
  }, [origin, later, tabId]);

  return { origin, allow, later };
}
