import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Palette = ReadonlyMap<string, string>;

function readPalette(css: string): Palette {
  const entries = [...css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})/gi)];
  return new Map(entries.map((match) => [match[1] ?? '', match[2] ?? '']));
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(palette: Palette, ink: string, surface: string): number {
  const [light = 0, dark = 0] = [ink, surface]
    .map((name) => luminance(palette.get(name) ?? '#000000'))
    .sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const SURFACES = ['surface-page', 'surface-card', 'surface-subtle', 'surface-elevated', 'surface-hover'];
const PAIRS: readonly (readonly [string, string])[] = [
  ...['ink-primary', 'ink-secondary', 'ink-muted'].flatMap((ink) =>
    SURFACES.map((surface) => [ink, surface] as const),
  ),
  ['accent-ink', 'accent-soft'],
  ['accent-ink', 'surface-card'],
  ['accent-ink', 'surface-elevated'],
  ['accent-on-solid', 'accent-solid'],
  ['accent-on-solid', 'accent-hover'],
  ['danger-on-solid', 'danger-solid'],
  ['danger-on-solid', 'danger-hover'],
  ['danger-ink', 'danger-soft'],
  ['warning-ink', 'warning-soft'],
];

describe('ui/colour contrast', () => {
  const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  const [light = '', dark = ''] = tokens.split('@media (prefers-color-scheme: dark)');

  it.each([
    ['light', light],
    ['dark', dark],
  ])('keeps every text colour at 4.5:1 or better in %s mode', (_mode, css) => {
    const palette = readPalette(css);
    const failing = PAIRS.map(([ink, surface]) => ({ ink, surface, ratio: contrast(palette, ink, surface) }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(palette.size).toBeGreaterThan(20);
    expect(failing).toEqual([]);
  });
});
