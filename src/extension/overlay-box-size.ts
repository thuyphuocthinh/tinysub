import { EMPTY_STABLE_SIZE, holdStableSize, type OverlayGeometry } from '../domain/overlay-geometry';
import type { OverlayDomRefs } from './overlay-dom';

/** Đặt cỡ chữ theo video và giữ kích thước khung để không co giãn theo từng từ. */
export class OverlayBoxSize {
  private stable = EMPTY_STABLE_SIZE;
  private fontSizePx = 0;

  applyFont({ box }: OverlayDomRefs, geo: OverlayGeometry): void {
    if (geo.fontSizePx !== this.fontSizePx) this.release(box);
    this.fontSizePx = geo.fontSizePx;
    box.style.fontSize = `${geo.fontSizePx}px`;
    box.style.setProperty('--ts-scale', String(geo.scale));
    box.style.setProperty('--ts-translated', `${geo.translatedEm}em`);
  }

  hold({ box, textWrap, translatedEl }: OverlayDomRefs, maxWidthPx: number): void {
    const widthPx = Math.ceil(Math.max(textWrap.offsetWidth, translatedEl.offsetWidth));
    box.style.minWidth = `${Math.min(Math.max(this.stable.widthPx, widthPx), maxWidthPx)}px`;

    const lastEl = translatedEl.hidden ? textWrap : translatedEl;
    const firstEl = textWrap.hidden ? translatedEl : textWrap;
    const heightPx = lastEl.offsetTop + lastEl.offsetHeight - firstEl.offsetTop;
    this.stable = holdStableSize(this.stable, widthPx, heightPx, performance.now());
    box.style.minHeight = `${this.stable.heightPx}px`;
  }

  release(box: HTMLElement | undefined): void {
    this.stable = EMPTY_STABLE_SIZE;
    box?.style.removeProperty('min-width');
    box?.style.removeProperty('min-height');
  }
}
