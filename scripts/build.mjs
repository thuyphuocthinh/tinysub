import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'dist');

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
