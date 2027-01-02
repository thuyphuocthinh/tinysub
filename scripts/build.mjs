import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'dist');

const JAPANESE_DICTIONARY = path.join(ROOT, 'public/dictionary/ja-en/info.json');
const MAX_DICTIONARY_DAYS = 45;
const DAY_MS = 86_400_000;

/** Giấy phép của JMdict đòi dữ liệu được cập nhật đều, nên bản cũ quá thì nhắc. */
function checkJapaneseDictionary() {
  if (!existsSync(JAPANESE_DICTIONARY)) throw new Error('Chưa có từ điển tiếng Nhật. Chạy: pnpm dictionary:ja');
  const { date } = JSON.parse(readFileSync(JAPANESE_DICTIONARY, 'utf8'));
  const days = Math.floor((Date.now() - Date.parse(date)) / DAY_MS);
  if (days > MAX_DICTIONARY_DAYS) console.warn(`⚠ Từ điển tiếng Nhật đã ${days} ngày tuổi. Chạy pnpm dictionary:ja trước khi đóng gói.`);
}

function buildInjectedScript(entry, name) {
  return build({
    root: ROOT,
    configFile: false,
    publicDir: false,
    build: {
      outDir: OUT_DIR,
      emptyOutDir: false,
      target: 'es2022',
      lib: {
        entry: path.join(ROOT, `src/extension/${entry}.ts`),
        name,
        formats: ['iife'],
        fileName: () => `${entry}.js`,
      },
      rollupOptions: { output: { extend: true } },
    },
  });
}

async function buildExtension() {
  checkJapaneseDictionary();
  // Pass 1: Extension pages (React + Tailwind v4), service worker, offscreen document, and WASM worker.
  await build({
    root: ROOT,
    configFile: false,
    publicDir: path.join(ROOT, 'public'),
    plugins: [react(), tailwindcss()],
    build: {
      outDir: OUT_DIR,
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: {
        input: {
          popup: path.join(ROOT, 'popup.html'),
          sidepanel: path.join(ROOT, 'sidepanel.html'),
          microphone: path.join(ROOT, 'microphone.html'),
          offscreen: path.join(ROOT, 'offscreen.html'),
          background: path.join(ROOT, 'src/extension/background.ts'),
          'tinyasr-worker': path.join(ROOT, 'src/engine/tinyasr.worker.ts'),
        },
        output: {
          format: 'es',
          entryFileNames: '[name].js',
          chunkFileNames: 'chunks/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  });

  // Pass 2: pure zero-React IIFEs so chrome.scripting.executeScript works on every page.
  await buildInjectedScript('content-overlay', 'TinySubOverlay');
  await buildInjectedScript('player-bridge', 'TinySubPlayerBridge');
}

buildExtension().catch((error) => {
  console.error(error);
  process.exit(1);
});
