import { detectDefaultLocale, getMessages } from '../domain/i18n';
import { formatDisplayTimestamp } from '../domain/subtitle-exporter';
import type {
  AppLocale,
  RuntimeMessage,
  SubtitleBackdropStyle,
  SubtitleDisplayPayload,
  SubtitleSessionStatus,
  VideoTimeSnapshot,
} from '../domain/tinyasr.types';
import {
  computeOverlayGeometry,
  computeToastGeometry,
  findActiveMedia,
  findActiveVideo,
} from './overlay-media';
import { OVERLAY_STYLES } from './overlay-styles';

const HOST_ID = 'tinysub-overlay-host';
const DEFAULT_FONT_SIZE_PX = 20;
const TOAST_DURATION_MS = 2_200;

interface TinySubWindow extends Window {
  __TINYSUB_OVERLAY_ACTIVE__?: boolean;
}

class SubtitleOverlayController {
  private host: HTMLDivElement | null = null;
  private box: HTMLDivElement | null = null;
  private toastEl: HTMLDivElement | null = null;
  private toastTimer: number | null = null;
  private committedEl: HTMLSpanElement | null = null;
  private liveEl: HTMLSpanElement | null = null;
  private translatedEl: HTMLDivElement | null = null;
  private statusEl: HTMLSpanElement | null = null;
  private resetBtn: HTMLButtonElement | null = null;
  private observedVideo: HTMLVideoElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafScheduled = false;
  private fontSizePx = DEFAULT_FONT_SIZE_PX;
  private backdrop: SubtitleBackdropStyle = 'glass';
  private locale: AppLocale = detectDefaultLocale();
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
    if (this.translatedEl) {
      this.translatedEl.textContent = '';
      this.translatedEl.hidden = true;
    }
    const copy = getMessages(this.locale).overlay;
    this.statusEl.hidden = false;
    this.statusEl.textContent = status === 'loading' ? copy.loading : copy.listening;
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
    if (this.translatedEl) {
      const cleanTrans = payload.translatedLine?.trim() ?? '';
      this.translatedEl.textContent = cleanTrans;
      this.translatedEl.hidden = !cleanTrans;
    }
    this.scheduleSync();
  }

  applyStyle(fontSizePx: number, backdrop: SubtitleBackdropStyle, locale?: AppLocale): void {
    this.fontSizePx = Math.max(14, Math.min(36, Math.round(fontSizePx)));
    this.backdrop = backdrop;
    if (locale) this.locale = locale;
    const copy = getMessages(this.locale).overlay;
    if (this.box) {
      this.box.style.fontSize = `${this.fontSizePx}px`;
      this.box.dataset.backdrop = this.backdrop;
      this.box.setAttribute('aria-label', copy.regionAriaLabel);
    }
    if (this.resetBtn) {
      this.resetBtn.setAttribute('aria-label', copy.resetPositionLabel);
      this.resetBtn.title = copy.resetPositionLabel;
    }
  }

  getVideoTime(): VideoTimeSnapshot {
    const media = findActiveMedia();
    if (!media || !Number.isFinite(media.currentTime)) {
      return { currentTime: 0, seekable: false };
    }
    return { currentTime: media.currentTime, seekable: true };
  }

  seekTo(seconds: number): boolean {
    const media = findActiveMedia();
    if (!media) return false;
    const clamped = Math.max(0, seconds);
    media.currentTime = clamped;
    this.showToast(getMessages(this.locale).overlay.jumpedTo(formatDisplayTimestamp(clamped)));
    return true;
  }

  showToast(message: string): void {
    this.ensureMounted();
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    this.syncToastPosition();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) this.toastEl.hidden = true;
      this.toastTimer = null;
    }, TOAST_DURATION_MS);
  }

  hide(): void {
    if (this.box) this.box.hidden = true;
    if (this.toastEl) this.toastEl.hidden = true;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.committedEl) this.committedEl.textContent = '';
    if (this.liveEl) this.liveEl.textContent = '';
    if (this.translatedEl) {
      this.translatedEl.textContent = '';
      this.translatedEl.hidden = true;
    }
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

    const translatedEl = document.createElement('div');
    translatedEl.className = 'ts-translated';
    translatedEl.hidden = true;

    const toastEl = document.createElement('div');
    toastEl.className = 'ts-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.hidden = true;

    const resetBtn = this.createResetButton();
    box.append(textWrap, translatedEl, resetBtn);
    this.bindDragging(box);
    shadow.append(style, toastEl, box);

    this.host = host;
    this.box = box;
    this.toastEl = toastEl;
    this.statusEl = statusEl;
    this.committedEl = committedEl;
    this.liveEl = liveEl;
    this.translatedEl = translatedEl;
    this.resetBtn = resetBtn;
    this.reparentHost();
  }

  private createResetButton(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ts-reset';
    btn.hidden = true;
    const resetLabel = getMessages(this.locale).overlay.resetPositionLabel;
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

  private syncToastPosition(): void {
    if (!this.toastEl || this.toastEl.hidden) return;
    const geo = computeToastGeometry(findActiveVideo());
    this.toastEl.style.left = `${geo.leftPx}px`;
    this.toastEl.style.top = `${geo.topPx}px`;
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

    const geo = computeOverlayGeometry(video, this.dragOffsetX, this.dragOffsetY);
    this.box.style.left = `${geo.leftPx}px`;
    this.box.style.maxWidth = `${geo.maxWidthPx}px`;
    this.box.style.bottom = `${geo.bottomPx}px`;
    if (this.resetBtn) this.resetBtn.hidden = this.dragOffsetX === 0 && this.dragOffsetY === 0;
    this.syncToastPosition();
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
    else if (message.type === 'OVERLAY_STYLE')
      overlay.applyStyle(message.fontSizePx, message.backdrop, message.locale);
    else if (message.type === 'OVERLAY_HIDE') overlay.hide();
    else if (message.type === 'OVERLAY_GET_VIDEO_TIME') {
      sendResponse(overlay.getVideoTime());
      return false;
    } else if (message.type === 'OVERLAY_SEEK') {
      sendResponse({ ok: overlay.seekTo(message.seconds) });
      return false;
    } else if (message.type === 'OVERLAY_TOAST') {
      overlay.showToast(message.message);
    }
    sendResponse({ ok: true });
    return false;
  });
}
