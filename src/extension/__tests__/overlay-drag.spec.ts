import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OverlayDrag } from '../overlay-drag';

const KEY = 'tinysub_overlay_position';

describe('extension/overlay-drag', () => {
  let saved: Record<string, unknown> = {};
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const stubStorage = () =>
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: saved[key] }),
          set: async (items: Record<string, unknown>) => void Object.assign(saved, items),
        },
      },
    });

  /** Khung giả bị chặn ở 40px bên phải, giống mép video. */
  const mount = () => {
    const box = new EventTarget() as HTMLElement;
    const drag = new OverlayDrag(() => undefined);
    box.getBoundingClientRect = () =>
      ({ left: Math.min(drag.offsetX, 40), top: -drag.offsetY }) as DOMRect;
    box.setPointerCapture = () => undefined;
    drag.attach(box);
    const fire = (type: string, props: object) => {
      const event = Object.assign(new Event(type, { cancelable: true }), props);
      box.dispatchEvent(event);
      return event;
    };
    return { drag, fire };
  };

  beforeEach(() => {
    saved = {};
    stubStorage();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('moves with the arrow keys and keeps them away from the video player', () => {
    const { drag, fire } = mount();
    const event = fire('keydown', { key: 'ArrowRight' });
    fire('keydown', { key: 'ArrowUp', shiftKey: true });
    expect([drag.offsetX, drag.offsetY]).toEqual([16, 64]);
    expect(event.defaultPrevented).toBe(true);
    expect(fire('keydown', { key: ' ' }).defaultPrevented).toBe(false);
    expect(fire('keydown', { key: 'ArrowLeft', altKey: true }).defaultPrevented).toBe(false);
  });

  it('does not build up hidden distance at the edge', () => {
    const { drag, fire } = mount();
    for (let i = 0; i < 10; i += 1) fire('keydown', { key: 'ArrowRight' });
    expect(drag.offsetX).toBeLessThanOrEqual(48);
  });

  it('remembers the position after a reload, and forgets it on reset', async () => {
    const first = mount();
    first.fire('pointerdown', { clientX: 0, clientY: 0, pointerId: 1 });
    first.fire('pointermove', { clientX: 30, clientY: -20 });
    first.fire('pointerup', {});
    await flush();
    const second = mount();
    await flush();
    expect([second.drag.offsetX, second.drag.offsetY]).toEqual([30, 20]);
    second.drag.reset();
    await flush();
    expect(saved[KEY]).toEqual({ x: 0, y: 0 });
  });

  it('ignores broken data and a missing extension context', async () => {
    saved[KEY] = { x: 'left' };
    const broken = mount();
    await flush();
    expect(broken.drag.isMoved).toBe(false);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('chrome', {});
    const orphan = mount();
    orphan.fire('keydown', { key: 'ArrowLeft' });
    await flush();
    expect(orphan.drag.offsetX).toBe(-16);
  });
});
