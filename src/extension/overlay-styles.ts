export const OVERLAY_STYLES = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 2147483647;
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
[hidden] {
  display: none !important;
}
.ts-box {
  position: fixed;
  transform: translateX(-50%);
  width: max-content;
  padding: 10px 18px;
  border-radius: 12px;
  color: #f8fafc;
  line-height: 1.45;
  text-align: center;
  pointer-events: auto;
  cursor: grab;
  user-select: none;
  touch-action: none;
  transition: opacity 120ms ease, background-color 150ms ease;
}
.ts-box[data-idle='true'] {
  opacity: 0;
  visibility: hidden;
  transition: opacity 400ms ease, visibility 400ms;
}
.ts-box:focus-visible {
  outline: 2px solid #2dd4bf;
  outline-offset: 3px;
}
.ts-box:active {
  cursor: grabbing;
}
.ts-box[data-backdrop='glass'] {
  background: rgba(10, 14, 23, 0.78);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
}
.ts-box[data-backdrop='solid'] {
  background: rgba(6, 9, 15, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.36);
}
.ts-box[data-backdrop='outline'] {
  background: transparent;
  border: none;
  padding: 4px 12px;
}
/* Đặt ở từng dòng chứ không ở khung: viền theo đúng cỡ chữ của dòng đó. */
.ts-box[data-backdrop='outline'] .ts-text,
.ts-box[data-backdrop='outline'] .ts-translated {
  padding: 0 0.15em;
  text-shadow:
    0.08em 0 0 #000,
    -0.08em 0 0 #000,
    0 0.08em 0 #000,
    0 -0.08em 0 #000,
    0.06em 0.06em 0 #000,
    -0.06em 0.06em 0 #000,
    0.06em -0.06em 0 #000,
    -0.06em -0.06em 0 #000,
    0 0.05em 0.3em rgba(0, 0, 0, 0.9);
}
.ts-text,
.ts-translated {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.ts-text {
  max-height: 2lh;
}
.ts-caption {
  color: #f8fafc;
  font-weight: 500;
}
.ts-translated {
  color: #f8fafc;
  font-size: var(--ts-translated, 1em);
  font-weight: 500;
  max-height: 2lh;
  transition: opacity 200ms ease;
}
.ts-box[data-bilingual='true'] .ts-text {
  font-size: 0.82em;
}
.ts-box[data-bilingual='true'] .ts-caption {
  color: #cbd5e1;
}
.ts-box[data-backdrop='outline'][data-bilingual='true'] .ts-caption {
  color: #e2e8f0;
}
.ts-box[data-bilingual='true'] .ts-translated {
  margin-top: 0.15em;
}
.ts-box[data-stale='true'] .ts-translated {
  opacity: 0.45;
}
.ts-status {
  color: #99f6e4;
  font-size: calc(14px * var(--ts-scale, 1));
  font-weight: 500;
}
.ts-reset {
  position: absolute;
  top: -12px;
  right: -10px;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(15, 23, 42, 0.92);
  color: #e2e8f0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity 150ms ease, background-color 150ms ease;
}
.ts-box:hover .ts-reset,
.ts-box:focus-visible .ts-reset,
.ts-reset:focus-visible {
  opacity: 1;
}
.ts-reset:hover {
  background: #0f766e;
  color: #ffffff;
}
.ts-reset:focus-visible {
  outline: 2px solid #2dd4bf;
  outline-offset: 2px;
}
.ts-reset svg {
  width: 12px;
  height: 12px;
}
.ts-toast {
  position: fixed;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 16px;
  background: rgba(15, 118, 110, 0.94);
  border: 1px solid rgba(94, 234, 212, 0.35);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.3;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
  pointer-events: none;
  width: max-content;
  max-width: min(88vw, 460px);
  box-sizing: border-box;
  text-align: center;
  text-wrap: balance;
}
@media (prefers-reduced-motion: reduce) {
  .ts-box,
  .ts-box[data-idle='true'],
  .ts-translated,
  .ts-reset {
    transition: none;
  }
}
`;
