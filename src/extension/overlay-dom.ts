import { getMessages } from '../domain/i18n';
import type { AppLocale, SubtitleBackdropStyle } from '../domain/tinyasr.types';
import { OVERLAY_STYLES } from './overlay-styles';

export const OVERLAY_HOST_ID = 'tinysub-overlay-host';

export interface OverlayDomRefs {
  readonly host: HTMLDivElement;
  readonly box: HTMLDivElement;
  readonly textWrap: HTMLDivElement;
  readonly statusEl: HTMLSpanElement;
  readonly committedEl: HTMLSpanElement;
  readonly liveEl: HTMLSpanElement;
  readonly translatedEl: HTMLDivElement;
  readonly toastEl: HTMLDivElement;
  readonly resetBtn: HTMLButtonElement;
}

export interface MountOverlayOptions {
  readonly fontSizePx: number;
  readonly backdrop: SubtitleBackdropStyle;
  readonly locale: AppLocale;
  readonly onResetPosition: () => void;
}

function createResetButton(locale: AppLocale, onResetPosition: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ts-reset';
  btn.hidden = true;
  const resetLabel = getMessages(locale).overlay.resetPositionLabel;
  btn.setAttribute('aria-label', resetLabel);
  btn.title = resetLabel;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5');
  svg.appendChild(path);
  btn.appendChild(svg);

  btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onResetPosition();
  });
  return btn;
}

let raisedOver: Element | null = null;

function openInside(host: HTMLElement, parent: Element): void {
  if (host.parentElement !== parent) parent.append(host);
  // Phần tử vào lớp trên cùng sau sẽ nằm trên, nên phải mở lại để vượt lên.
  else if (host.matches(':popover-open')) host.hidePopover();
  host.showPopover();
}

/** Đưa khung lên lớp trên cùng của trình duyệt, đè lên cả phần tử đang toàn màn hình. */
export function keepOverlayOnTop(host: HTMLElement): void {
  const fullscreen = document.fullscreenElement;
  if (host.matches(':popover-open') && raisedOver === fullscreen) return;
  raisedOver = fullscreen;
  if (fullscreen) {
    // Chrome chỉ nhận chuột bên trong phần tử toàn màn hình, nên ưu tiên đặt khung ở đó để còn kéo được.
    openInside(host, fullscreen);
    if (host.getClientRects().length > 0) return;
    // <video>, iframe và Shadow DOM không vẽ phần con thêm vào: đặt ở body thì vẫn đọc được phụ đề.
  }
  openInside(host, document.body ?? document.documentElement);
}

export function clearOverlayText(dom: OverlayDomRefs): void {
  dom.committedEl.textContent = '';
  dom.liveEl.textContent = '';
  dom.translatedEl.textContent = '';
  dom.translatedEl.hidden = true;
}

export function mountOverlayShadowDom(options: MountOverlayOptions): OverlayDomRefs {
  document.getElementById(OVERLAY_HOST_ID)?.remove();

  const host = document.createElement('div');
  host.id = OVERLAY_HOST_ID;
  host.popover = 'manual';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = OVERLAY_STYLES;

  const copy = getMessages(options.locale).overlay;
  const box = document.createElement('div');
  box.className = 'ts-box';
  box.dataset.backdrop = options.backdrop;
  box.dataset.translatedPrimary = 'false';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', copy.regionAriaLabel);
  box.tabIndex = 0;
  box.style.fontSize = `${options.fontSizePx}px`;
  box.hidden = true;

  const textWrap = document.createElement('div');
  textWrap.className = 'ts-text';
  const statusEl = document.createElement('span');
  statusEl.className = 'ts-status';
  // Chữ phụ đề đổi liên tục nên không được đọc lên; chỉ trạng thái và thông báo ngắn mới đọc.
  statusEl.setAttribute('role', 'status');
  const committedEl = document.createElement('span');
  committedEl.className = 'ts-committed';
  const liveEl = document.createElement('span');
  liveEl.className = 'ts-live';
  // Khung cha neo nội dung xuống đáy: thiếu chỗ thì dòng cũ nhất bị che, chữ mới nhất luôn hiện.
  const textFlow = document.createElement('div');
  textFlow.append(statusEl, committedEl, liveEl);
  textWrap.append(textFlow);

  const translatedEl = document.createElement('div');
  translatedEl.className = 'ts-translated';
  translatedEl.hidden = true;

  const toastEl = document.createElement('div');
  toastEl.className = 'ts-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  toastEl.hidden = true;

  const resetBtn = createResetButton(options.locale, options.onResetPosition);
  box.append(textWrap, translatedEl, resetBtn);
  shadow.append(style, toastEl, box);

  return { host, box, textWrap, statusEl, committedEl, liveEl, translatedEl, toastEl, resetBtn };
}
