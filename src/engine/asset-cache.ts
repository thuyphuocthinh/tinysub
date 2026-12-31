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

export async function fetchCachedBuffer(
  cacheKey: string,
  urls: readonly string[],
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const cache = await openCache();
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached.arrayBuffer();
  }

  let lastError = new Error(`No URLs configured for ${cacheKey}`);
  for (const url of urls) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) {
        lastError = new Error(`HTTP ${response.status} fetching ${url}`);
        continue;
      }
      const buffer = await response.arrayBuffer();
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

async function fetchBestWasm(signal?: AbortSignal): Promise<ArrayBuffer> {
  try {
    const relaxed = await fetchCachedBuffer(
      'https://tinysub.local/runtime/tinyasr-relaxed.wasm',
      RUNTIME_ASSET_URLS.wasmRelaxed,
      signal,
    );
    if (WebAssembly.validate(relaxed)) return relaxed;
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
  }
  return fetchCachedBuffer(
    'https://tinysub.local/runtime/tinyasr.wasm',
    RUNTIME_ASSET_URLS.wasmStandard,
    signal,
  );
}

export async function loadRuntimeBuffers(signal?: AbortSignal): Promise<RuntimeBuffers> {
  const [wasm, vadCompressed] = await Promise.all([
    fetchBestWasm(signal),
    fetchCachedBuffer(
      'https://tinysub.local/runtime/silero_vad.onnx.gz',
      RUNTIME_ASSET_URLS.vad,
      signal,
    ),
  ]);
  const vad = await gunzipBuffer(vadCompressed);
  return { wasm, vad };
}

export async function loadLanguageModelBuffer(
  pack: LanguageModelPack,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const compressed = await fetchCachedBuffer(
    `https://tinysub.local/models/${pack.file}.gz`,
    pack.urls,
    signal,
  );
  return gunzipBuffer(compressed);
}

export async function loadLidModelBuffer(signal?: AbortSignal): Promise<ArrayBuffer> {
  const compressed = await fetchCachedBuffer(
    'https://tinysub.local/models/tinylid.bin.gz',
    RUNTIME_ASSET_URLS.lid,
    signal,
  );
  return gunzipBuffer(compressed);
}
