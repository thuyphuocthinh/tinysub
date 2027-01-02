import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { lookUpDictionary } from '../dictionary';

const PACK = fileURLToPath(new URL('../../../public/dictionary/en-vi/', import.meta.url));
const readPack = vi.fn((url: string) => Promise.resolve(new Response(readFileSync(PACK + (url.split('/').at(-1) ?? '')))));

/** Dùng đúng gói từ điển đi kèm app, không dùng dữ liệu giả. */
describe('engine/dictionary', () => {
  beforeAll(() => {
    vi.stubGlobal('chrome', { runtime: { getURL: (path: string) => path } });
    vi.stubGlobal('fetch', readPack);
  });

  it('finds the base word behind regular and irregular forms', async () => {
    expect((await lookUpDictionary('Went'))?.headword).toBe('go');
    expect((await lookUpDictionary('came'))?.headword).toBe('come');
    expect((await lookUpDictionary('stopped'))?.headword).toBe('stop');
    expect((await lookUpDictionary('children'))?.headword).toBe('child');
  });

  it('shows verb meanings first for a verb form, but not for a plural', async () => {
    expect((await lookUpDictionary('left'))?.senses[0]?.pos).toBe('verb');
    expect((await lookUpDictionary('looked'))?.senses[0]?.pos).toBe('verb');
    expect((await lookUpDictionary('men'))?.senses[0]?.pos).toBe('noun');
  });

  it('puts everyday words before abbreviations spelled the same', async () => {
    expect((await lookUpDictionary('win'))?.senses[0]?.gloss).not.toContain('Windows');
  });

  it('returns nothing instead of guessing from an unrelated word', async () => {
    expect(await lookUpDictionary('hexafluoride')).toBeNull();
    expect(await lookUpDictionary('constructor')).not.toBeUndefined();
    expect(await lookUpDictionary('été')).toBeNull();
  });

  it('reads each letter once', async () => {
    readPack.mockClear();
    await Promise.all([lookUpDictionary('zebra'), lookUpDictionary('zone'), lookUpDictionary('zoo')]);
    expect(readPack).toHaveBeenCalledTimes(1);
  });

  it('stays small enough to ship with the extension', () => {
    const bytes = readdirSync(PACK).reduce((sum, name) => sum + statSync(PACK + name).size, 0);
    expect(bytes).toBeLessThan(3_500_000);
  });
});
