import { detectDefaultLocale, getMessages } from '../domain/i18n';
import { formatDisplayTimestamp } from '../domain/subtitle-exporter';
import type {
  AppLocale,
  RuntimeMessage,
  SubtitleBackdropStyle,
  SubtitleDisplayMode,
  SubtitleDisplayPayload,
  SubtitleSessionStatus,
  VideoTimeSnapshot,
} from '../domain/tinyasr.types';
import { EMPTY_STABLE_SIZE, holdStableSize } from '../domain/overlay-geometry';
import { resolveOverlayVisibility } from '../domain/translation-policy';
import { clearOverlayText, mountOverlayShadowDom, type OverlayDomRefs } from './overlay-dom';
import { OverlayDrag } from './overlay-drag';
import { IdleTimer } from './overlay-idle';
import {
  computeOverlayGeometry,
  computeToastGeometry,
  findActiveAnchorElement,
  findActiveMedia,
} from './overlay-media';

const DEFAULT_FONT_SIZE_PX = 20;
const TOAST_DURATION_MS = 2_200;
const IDLE_HIDE_MS = 5_000;
const SPEECH_HINT_DELAY_MS = 10_000;

interface TinySubWindow extends Window {
  __TINYSUB_OVERLAY_ACTIVE__?: boolean;
}

interface OverlayStyleOptions {
  readonly fontSizePx: number;
  readonly backdrop: SubtitleBackdropStyle;
  readonly displayMode?: SubtitleDisplayMode;
  readonly locale?: AppLocale;
}

class SubtitleOverlayController {
  private dom: OverlayDomRefs | null = null;
  private toastTimer: number | null = null;
  private observedAnchor: Element | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafScheduled = false;
  private fontSizePx = DEFAULT_FONT_SIZE_PX;
  private backdrop: SubtitleBackdropStyle = 'glass';
  private displayMode: SubtitleDisplayMode = 'both';
  private locale: AppLocale = detectDefaultLocale();
  private active = false;
  private contentVisible = false;
  private lastStatus: SubtitleSessionStatus | null = null;
  private lastPayload: SubtitleDisplayPayload | null = null;
  private stableSize = EMPTY_STABLE_SIZE;
  private hintTimer: number | null = null;
  private hintShown = false;
  private readonly drag = new OverlayDrag(() => this.syncPosition());
  private readonly idle = new IdleTimer({
    delayMs: IDLE_HIDE_MS,
    // Đang di chuyển khung bằng bàn phím thì cũng chưa ẩn.
    isPaused: () =>
      findActiveMedia()?.paused === true || this.dom?.box.matches(':focus-visible') === true,
    onIdle: () => this.setIdle(true),
  });

  constructor() {
    const schedule = () => this.scheduleSync();
    document.addEventListener('fullscreenchange', () => {
      this.reparentHost();
      this.scheduleSync();
    });
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.visualViewport?.addEventListener('resize', schedule, { passive: true });
    window.visualViewport?.addEventListener('scroll', schedule, { passive: true });
  }

  showStatus(status: SubtitleSessionStatus): void {
    this.ensureMounted();
    this.active = true;
    this.lastStatus = status;
    this.lastPayload = null;
    this.resetTimers();
    this.releaseStableSize();
    this.renderStatus(status);
    if (status !== 'detecting') return;
    this.hintTimer = window.setTimeout(() => this.renderStatus(status, true), SPEECH_HINT_DELAY_MS);
  }

  updateText(payload: SubtitleDisplayPayload): void {
    this.ensureMounted();
    const { committedLine, liveLine, translatedLine } = payload;
    if (!committedLine && !liveLine && !translatedLine?.trim()) return;
    if (this.lastStatus) this.resetTimers();
    if (!this.idle.touch([committedLine, liveLine, translatedLine].join('|'))) return;
    this.setIdle(false);
    this.active = true;
    this.lastStatus = null;
    this.lastPayload = payload;
    this.renderPayload(payload);
  }

  applyStyle(options: OverlayStyleOptions): void {
    const fontSizePx = Math.max(14, Math.min(36, Math.round(options.fontSizePx)));
    const sameLayout = fontSizePx === this.fontSizePx && options.displayMode === this.displayMode;
    if (!sameLayout) this.releaseStableSize();
    this.fontSizePx = fontSizePx;
    this.backdrop = options.backdrop;
    if (options.displayMode) this.displayMode = options.displayMode;
    if (options.locale) this.locale = options.locale;

    const copy = getMessages(this.locale).overlay;
    if (this.dom) {
      this.dom.box.style.fontSize = `${this.fontSizePx}px`;
      this.dom.box.dataset.backdrop = this.backdrop;
      this.dom.box.setAttribute('aria-label', copy.regionAriaLabel);
      this.dom.resetBtn.setAttribute('aria-label', copy.resetPositionLabel);
      this.dom.resetBtn.title = copy.resetPositionLabel;
    }
    if (!this.active) return;
    if (this.lastPayload) {
      this.setIdle(false);
      this.idle.restart();
      this.renderPayload(this.lastPayload);
    } else if (this.lastStatus) this.renderStatus(this.lastStatus, this.hintShown);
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
    if (!this.dom) return;
    this.dom.toastEl.textContent = message;
    this.dom.toastEl.hidden = false;
    this.syncToastPosition();
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.dom) this.dom.toastEl.hidden = true;
      this.toastTimer = null;
    }, TOAST_DURATION_MS);
  }

  hide(): void {
    this.active = false;
    this.contentVisible = false;
    this.lastStatus = null;
    this.lastPayload = null;
    this.resetTimers();
    this.releaseStableSize();
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.dom) {
      this.dom.box.hidden = true;
      this.dom.toastEl.hidden = true;
      clearOverlayText(this.dom);
      this.dom.statusEl.textContent = '';
    }
    this.resizeObserver?.disconnect();
    this.observedAnchor = null;
  }

  private renderStatus(status: SubtitleSessionStatus, withHint = false): void {
    this.hintShown = withHint;
    if (!this.dom) return;
    if (this.displayMode === 'hidden') {
      this.contentVisible = false;
      this.dom.box.hidden = true;
      return;
    }
    const { overlay: copy, session } = getMessages(this.locale);
    this.contentVisible = true;
    this.dom.box.dataset.translatedPrimary = 'false';
    this.dom.textWrap.hidden = false;
    clearOverlayText(this.dom);
    this.dom.statusEl.hidden = false;
    this.dom.statusEl.textContent = copy.status[status] + (withHint ? ` ${session.waitingHint}` : '');
    this.syncPosition();
  }

  private renderPayload(payload: SubtitleDisplayPayload): void {
    if (!this.dom) return;
    const cleanTrans = payload.translatedLine?.trim() ?? '';
    const hasOriginal = Boolean(payload.committedLine || payload.liveLine);
    const vis = resolveOverlayVisibility(this.displayMode, hasOriginal, Boolean(cleanTrans));

    this.contentVisible = !vis.hideBox;
    this.dom.box.dataset.translatedPrimary = vis.translatedPrimary ? 'true' : 'false';
    this.dom.statusEl.hidden = true;
    this.dom.textWrap.hidden = !vis.showOriginal;
    this.dom.committedEl.textContent = vis.showOriginal ? payload.committedLine : '';
    const spacer = payload.committedLine && payload.liveLine ? ' ' : '';
    this.dom.liveEl.textContent = vis.showOriginal ? `${spacer}${payload.liveLine}` : '';
    this.dom.translatedEl.textContent = vis.showTranslated ? cleanTrans : '';
    this.dom.translatedEl.hidden = !vis.showTranslated;
    if (vis.hideBox) this.dom.box.hidden = true;
    else this.syncPosition();
  }

  private ensureMounted(): void {
    if (this.dom && this.dom.host.isConnected) return;
    this.dom = mountOverlayShadowDom({
      fontSizePx: this.fontSizePx,
      backdrop: this.backdrop,
      locale: this.locale,
      onResetPosition: () => this.drag.reset(),
    });
    this.drag.attach(this.dom.box);
    this.reparentHost();
  }

  private reparentHost(): void {
    if (!this.dom) return;
    const target = document.fullscreenElement ?? document.body ?? document.documentElement;
    if (target && this.dom.host.parentElement !== target) target.appendChild(this.dom.host);
  }

  private scheduleSync(): void {
    if (this.rafScheduled || !this.dom || !this.active) return;
    this.rafScheduled = true;
    window.requestAnimationFrame(() => {
      this.rafScheduled = false;
      this.syncPosition();
    });
  }

  private syncToastPosition(anchor?: Element | null): void {
    if (!this.dom || this.dom.toastEl.hidden) return;
    const targetAnchor = anchor === undefined ? findActiveAnchorElement() : anchor;
    const geo = computeToastGeometry(targetAnchor);
    if (!geo.visible) {
      this.dom.toastEl.hidden = true;
      return;
    }
    this.dom.toastEl.style.left = `${geo.leftPx}px`;
    this.dom.toastEl.style.top = `${geo.topPx}px`;
  }

  private syncPosition(): void {
    if (!this.dom || !this.active) return;
    const anchor = findActiveAnchorElement();
    if (anchor !== this.observedAnchor) {
      this.resizeObserver?.disconnect();
      this.observedAnchor = anchor;
      if (anchor && typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.scheduleSync());
        this.resizeObserver.observe(anchor);
      }
    }

    if (!this.contentVisible) {
      this.dom.box.hidden = true;
      this.syncToastPosition(anchor);
      return;
    }

    const geo = computeOverlayGeometry(anchor, this.drag.offsetX, this.drag.offsetY);
    this.dom.box.hidden = !geo.visible;
    if (geo.visible) {
      this.dom.box.style.left = `${geo.leftPx}px`;
      this.dom.box.style.maxWidth = `${geo.maxWidthPx}px`;
      this.dom.box.style.bottom = `${geo.bottomPx}px`;
      this.dom.resetBtn.hidden = !this.drag.isMoved;
      if (this.lastPayload) this.holdBoxSize(geo.maxWidthPx);
    }
    this.syncToastPosition(anchor);
  }

  private holdBoxSize(maxWidthPx: number): void {
    if (!this.dom) return;
    const { box, textWrap, translatedEl } = this.dom;
    const widthPx = Math.ceil(Math.max(textWrap.offsetWidth, translatedEl.offsetWidth));
    box.style.minWidth = `${Math.min(Math.max(this.stableSize.widthPx, widthPx), maxWidthPx)}px`;

    const lastEl = translatedEl.hidden ? textWrap : translatedEl;
    const firstEl = textWrap.hidden ? translatedEl : textWrap;
    const heightPx = lastEl.offsetTop + lastEl.offsetHeight - firstEl.offsetTop;
    this.stableSize = holdStableSize(this.stableSize, widthPx, heightPx, performance.now());
    box.style.minHeight = `${this.stableSize.heightPx}px`;
  }

  private releaseStableSize(): void {
    this.stableSize = EMPTY_STABLE_SIZE;
    this.dom?.box.style.removeProperty('min-width');
    this.dom?.box.style.removeProperty('min-height');
  }

  /** Mờ dần khi im lặng; khung co về đúng nội dung khi hiện lại, không co lúc đang mờ. */
  private setIdle(idle: boolean): void {
    if (!this.dom) return;
    const { dataset } = this.dom.box;
    if (!idle && dataset.idle === 'true') this.releaseStableSize();
    dataset.idle = String(idle);
  }

  private resetTimers(): void {
    this.idle.stop();
    this.setIdle(false);
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = null;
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
    else if (message.type === 'OVERLAY_STYLE') {
      overlay.applyStyle({
        fontSizePx: message.fontSizePx,
        backdrop: message.backdrop,
        displayMode: message.displayMode,
        locale: message.locale,
      });
    } else if (message.type === 'OVERLAY_HIDE') overlay.hide();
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
