/** Ẩn phụ đề trên video trong lúc người dùng luyện một câu. Đóng Side Panel thì kết nối tự đứt. */
import { PRACTICE_PORT } from '../domain/practice';

let openPorts = 0;

export function isPractising(): boolean {
  return openPorts > 0;
}

export function watchPractice(onChange: (practising: boolean) => void): void {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PRACTICE_PORT) return;
    openPorts += 1;
    if (openPorts === 1) onChange(true);
    port.onDisconnect.addListener(() => {
      openPorts -= 1;
      if (openPorts === 0) onChange(false);
    });
  });
}
