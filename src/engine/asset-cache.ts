import { joinDownloads, type DownloadListener } from '../domain/download-progress';
import {
  RUNTIME_ASSET_URLS,
  TINYASR_CACHE_NAME,
  type LanguageModelPack,
} from '../domain/tinyasr.types';

const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;

export interface RuntimeBuffers {
  readonly wasm: ArrayBuffer;
  readonly vad: ArrayBuffer;
}

export async function gunzipBuffer(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const header = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (header[0] !== GZIP_MAGIC_0 || header[1] !== GZIP_MAGIC_1) return buffer;
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function openCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    return await caches.open(TINYASR_CACHE_NAME);
  } catch (error: unknown) {
    console.warn('TinySub Cache API unavailable:', error);
    return null;
  }
}

async function readWithProgress(response: Response, onDownload: DownloadListener): Promise<ArrayBuffer> {
  if (!response.body) return response.arrayBuffer();
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks: Uint8Array[] = [];
  let received = 0;
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value);
    received += part.value.byteLength;
    // Máy chủ nén khi truyền thì dung lượng nhận được lớn hơn con số đã báo: coi như không biết.
    onDownload(received <= total ? received / total : null);
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

export async function fetchCachedBuffer(
  cacheKey: string,
  urls: readonly string[],
  signal?: AbortSignal,
  onDownload?: DownloadListener,
): Promise<ArrayBuffer> {
  const cache = await openCache();
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached.arrayBuffer();
  }
  onDownload?.(null);

  let lastError = new Error(`No URLs configured for ${cacheKey}`);
  for (const url of urls) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status} fetching ${url}`);
        continue;
      }
      const buffer = await (onDownload ? readWithProgress(response, onDownload) : response.arrayBuffer());
      if (cache) {
        await cache.put(cacheKey, new Response(buffer.slice(0))).catch((err: unknown) => {
          console.warn('TinySub cache put skipped:', err);
        });
      }
      return buffer;
    } catch (error: unknown) {
      if (signal?.aborted) throw error;
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError;
}

async function fetchBestWasm(signal?: AbortSignal, onDownload?: DownloadListener): Promise<ArrayBuffer> {
  try {
    const relaxed = await fetchCachedBuffer(
      'https://tinysub.local/runtime/tinyasr-relaxed.wasm',
      RUNTIME_ASSET_URLS.wasmRelaxed,
      signal,
      onDownload,
    );
    if (WebAssembly.validate(relaxed)) return relaxed;
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
  }
  return fetchCachedBuffer(
    'https://tinysub.local/runtime/tinyasr.wasm',
    RUNTIME_ASSET_URLS.wasmStandard,
    signal,
    onDownload,
  );
}

export async function loadRuntimeBuffers(
  signal?: AbortSignal,
  onDownload?: DownloadListener,
): Promise<RuntimeBuffers> {
  const [onWasm, onVad] = onDownload ? joinDownloads(2, onDownload) : [];
  const [wasm, vadCompressed] = await Promise.all([
    fetchBestWasm(signal, onWasm),
    fetchCachedBuffer(
      'https://tinysub.local/runtime/silero_vad.onnx.gz',
      RUNTIME_ASSET_URLS.vad,
      signal,
      onVad,
    ),
  ]);
  const vad = await gunzipBuffer(vadCompressed);
  return { wasm, vad };
}

export async function loadLanguageModelBuffer(
  pack: LanguageModelPack,
  signal?: AbortSignal,
  onDownload?: DownloadListener,
): Promise<ArrayBuffer> {
  const compressed = await fetchCachedBuffer(
    `https://tinysub.local/models/${pack.file}.gz`,
    pack.urls,
    signal,
    onDownload,
  );
  return gunzipBuffer(compressed);
}

export async function loadLidModelBuffer(
  signal?: AbortSignal,
  onDownload?: DownloadListener,
): Promise<ArrayBuffer> {
  const compressed = await fetchCachedBuffer(
    'https://tinysub.local/models/tinylid.bin.gz',
    RUNTIME_ASSET_URLS.lid,
    signal,
    onDownload,
  );
  return gunzipBuffer(compressed);
}
