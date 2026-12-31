import type {
  RuntimeMessage,
  SubtitleBackdropStyle,
  SubtitleDisplayPayload,
  SubtitleSessionStatus,
} from '../domain/tinyasr.types';
import { OVERLAY_STYLES } from './overlay-styles';

const HOST_ID = 'tinysub-overlay-host';
const MIN_BOTTOM_PX = 16;
const TOP_MARGIN_PX = 96;
const DEFAULT_BOTTOM_PX = 52;
const VIDEO_CONTROL_CLEARANCE_PX = 64;
const DEFAULT_FONT_SIZE_PX = 20;
const MAX_OVERLAY_WIDTH_PX = 760;
const MIN_OVERLAY_WIDTH_PX = 260;

interface TinySubWindow extends Window {
  __TINYSUB_OVERLAY_ACTIVE__?: boolean;
}

function findActiveVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll('video'));
  let best: HTMLVideoElement | null = null;
  let bestScore = 0;

  for (const video of videos) {
    const rect = video.getBoundingClientRect();
    if (rect.width < 160 || rect.height < 90) continue;
    const isVisible = rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
    if (!isVisible) continue;
    const area = rect.width * rect.height;
    const playingBonus = !video.paused && video.readyState >= 2 ? 4 : 1;
    const score = area * playingBonus;
    if (score > bestScore) {
      bestScore = score;
      best = video;
    }
  }
  return best;
}

class SubtitleOverlayController {
  private host: HTMLDivElement | null = null;
  private box: HTMLDivElement | null = null;
  private committedEl: HTMLSpanElement | null = null;
  private liveEl: HTMLSpanElement | null = null;
  private statusEl: HTMLSpanElement | null = null;
  private resetBtn: HTMLButtonElement | null = null;
  private observedVideo: HTMLVideoElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafScheduled = false;
  private fontSizePx = DEFAULT_FONT_SIZE_PX;
  private backdrop: SubtitleBackdropStyle = 'glass';
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragBaseX = 0;
  private dragBaseY = 0;
  private dragging = false;

  constructor() {
    const schedule = () => this.scheduleSync();
    document.addEventListener('fullscreenchange', () => {
      this.reparentHost();
      this.scheduleSync();
    });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
  }

  showStatus(status: SubtitleSessionStatus): void {
    this.ensureMounted();
    if (!this.box || !this.statusEl || !this.committedEl || !this.liveEl) return;
    this.box.hidden = false;
    this.committedEl.textContent = '';
    this.liveEl.textContent = '';
    this.statusEl.hidden = false;
    this.statusEl.textContent = status === 'loading' ? 'Đang tải…' : 'Đang nghe…';
    this.syncPosition();
  }

  updateText(payload: SubtitleDisplayPayload): void {
    this.ensureMounted();
    if (!this.box || !this.statusEl || !this.committedEl || !this.liveEl) return;
    if (!payload.committedLine && !payload.liveLine) return;
    this.box.hidden = false;
    this.statusEl.hidden = true;
    this.committedEl.textContent = payload.committedLine;
    const spacer = payload.committedLine && payload.liveLine ? ' ' : '';
    this.liveEl.textContent = `${spacer}${payload.liveLine}`;
    this.scheduleSync();
  }

  applyStyle(fontSizePx: number, backdrop: SubtitleBackdropStyle): void {
    this.fontSizePx = Math.max(14, Math.min(36, Math.round(fontSizePx)));
    this.backdrop = backdrop;
    if (this.box) {
      this.box.style.fontSize = `${this.fontSizePx}px`;
      this.box.dataset.backdrop = this.backdrop;
    }
  }

  hide(): void {
    if (this.box) this.box.hidden = true;
    if (this.committedEl) this.committedEl.textContent = '';
    if (this.liveEl) this.liveEl.textContent = '';
    if (this.statusEl) this.statusEl.textContent = '';
    this.resizeObserver?.disconnect();
    this.observedVideo = null;
  }

  private ensureMounted(): void {
    if (this.host && this.host.isConnected) return;
    document.getElementById(HOST_ID)?.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = OVERLAY_STYLES;

    const box = document.createElement('div');
    box.className = 'ts-box';
    box.dataset.backdrop = this.backdrop;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Live subtitles');
    box.setAttribute('aria-live', 'polite');
    box.style.fontSize = `${this.fontSizePx}px`;
    box.hidden = true;

    const textWrap = document.createElement('div');
    textWrap.className = 'ts-text';
    const statusEl = document.createElement('span');
    statusEl.className = 'ts-status';
    const committedEl = document.createElement('span');
    committedEl.className = 'ts-committed';
    const liveEl = document.createElement('span');
    liveEl.className = 'ts-live';
    textWrap.append(statusEl, committedEl, liveEl);

    const resetBtn = this.createResetButton();
    box.append(textWrap, resetBtn);
    this.bindDragging(box);
    shadow.append(style, box);

    this.host = host;
    this.box = box;
    this.statusEl = statusEl;
    this.committedEl = committedEl;
    this.liveEl = liveEl;
    this.resetBtn = resetBtn;
    this.reparentHost();
  }

  private createResetButton(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ts-reset';
    btn.hidden = true;
    btn.setAttribute('aria-label', 'Căn giữa lại phụ đề');
    btn.title = 'Căn giữa lại phụ đề';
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
      this.dragOffsetX = 0;
      this.dragOffsetY = 0;
      this.syncPosition();
    });
    return btn;
  }

  private reparentHost(): void {
    if (!this.host) return;
    const target = document.fullscreenElement ?? document.body ?? document.documentElement;
    if (target && this.host.parentElement !== target) target.appendChild(this.host);
  }

  private scheduleSync(): void {
    if (this.rafScheduled || !this.box || this.box.hidden) return;
    this.rafScheduled = true;
    window.requestAnimationFrame(() => {
      this.rafScheduled = false;
      this.syncPosition();
    });
  }

  private syncPosition(): void {
    if (!this.box || this.box.hidden) return;
    const video = findActiveVideo();
    if (video !== this.observedVideo) {
      this.resizeObserver?.disconnect();
      this.observedVideo = video;
      if (video && typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.scheduleSync());
        this.resizeObserver.observe(video);
      }
    }

    let centerX = window.innerWidth / 2;
    let maxWidth = Math.min(window.innerWidth * 0.82, MAX_OVERLAY_WIDTH_PX);
    let baseBottom = DEFAULT_BOTTOM_PX;

    if (video) {
      const rect = video.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      maxWidth = Math.max(MIN_OVERLAY_WIDTH_PX, Math.min(rect.width - 36, MAX_OVERLAY_WIDTH_PX));
      if (rect.bottom <= window.innerHeight) {
        baseBottom = Math.max(MIN_BOTTOM_PX, window.innerHeight - rect.bottom + VIDEO_CONTROL_CLEARANCE_PX);
      }
    }

    const halfWidth = maxWidth / 2;
    const clampedX = Math.max(halfWidth + 8, Math.min(window.innerWidth - halfWidth - 8, centerX + this.dragOffsetX));
    const maxBottom = Math.max(MIN_BOTTOM_PX, window.innerHeight - TOP_MARGIN_PX);
    const clampedBottom = Math.max(MIN_BOTTOM_PX, Math.min(maxBottom, baseBottom + this.dragOffsetY));

    this.box.style.left = `${Math.round(clampedX)}px`;
    this.box.style.maxWidth = `${Math.round(maxWidth)}px`;
    this.box.style.bottom = `${Math.round(clampedBottom)}px`;
    if (this.resetBtn) {
      this.resetBtn.hidden = this.dragOffsetX === 0 && this.dragOffsetY === 0;
    }
  }

  private bindDragging(box: HTMLDivElement): void {
    box.addEventListener('pointerdown', (event) => {
      this.dragging = true;
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      this.dragBaseX = this.dragOffsetX;
      this.dragBaseY = this.dragOffsetY;
      box.setPointerCapture(event.pointerId);
    });
    box.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
      this.dragOffsetX = this.dragBaseX + (event.clientX - this.dragStartX);
      this.dragOffsetY = this.dragBaseY + (this.dragStartY - event.clientY);
      this.syncPosition();
    });
    const endDrag = () => {
      this.dragging = false;
    };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);
  }
}

const typedWindow = window as TinySubWindow;
if (!typedWindow.__TINYSUB_OVERLAY_ACTIVE__) {
  typedWindow.__TINYSUB_OVERLAY_ACTIVE__ = true;
  const overlay = new SubtitleOverlayController();

  chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
    if (!message || message.target !== 'overlay') return false;
    if (message.type === 'OVERLAY_STATUS') overlay.showStatus(message.status);
    else if (message.type === 'OVERLAY_UPDATE') overlay.updateText(message.payload);
    else if (message.type === 'OVERLAY_STYLE') overlay.applyStyle(message.fontSizePx, message.backdrop);
    else if (message.type === 'OVERLAY_HIDE') overlay.hide();
    sendResponse({ ok: true });
    return false;
  });
}
