import { afterEach, describe, expect, it, vi } from 'vitest';
import { joinDownloads, scaleDownload, type DownloadRatio } from '../../domain/download-progress';
import { fetchCachedBuffer } from '../asset-cache';

function respond(chunks: readonly number[][], contentLength?: number): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new Uint8Array(chunk));
      controller.close();
    },
  });
  const headers = contentLength === undefined ? undefined : { 'content-length': String(contentLength) };
  return new Response(body, { headers });
}

async function download(response: Response) {
  vi.stubGlobal('fetch', async () => response);
  const seen: DownloadRatio[] = [];
  const buffer = await fetchCachedBuffer('key', ['https://a.dev/x'], undefined, (ratio) => seen.push(ratio));
  return { seen, bytes: [...new Uint8Array(buffer)] };
}

describe('engine/asset-cache download progress', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports how much has arrived and keeps the bytes intact', async () => {
    const { seen, bytes } = await download(respond([[1, 2], [3, 4]], 4));
    expect(seen).toEqual([null, 0.5, 1]);
    expect(bytes).toEqual([1, 2, 3, 4]);
  });

  it('reports an unknown amount without a size, or when the size is wrong', async () => {
    expect((await download(respond([[1], [2]]))).seen).toEqual([null, null, null]);
    expect((await download(respond([[1, 2, 3]], 2))).seen).toEqual([null, null]);
  });

  it('stays silent when the file is already on this device', async () => {
    const cached = { match: async () => new Response(new Uint8Array([9])), put: async () => undefined };
    vi.stubGlobal('caches', { open: async () => cached });
    const { seen, bytes } = await download(respond([[1]], 1));
    expect(seen).toEqual([]);
    expect(bytes).toEqual([9]);
  });

  it('joins parallel files and maps a stage onto part of the bar', () => {
    const seen: DownloadRatio[] = [];
    const [first, second] = joinDownloads(2, scaleDownload(0.2, 1, (ratio) => seen.push(ratio)));
    first?.(0.5);
    second?.(null);
    second?.(1);
    expect(seen[0]).toBeCloseTo(0.6);
    expect(seen[1]).toBeNull();
    expect(seen[2]).toBeCloseTo(0.8);
  });
});
