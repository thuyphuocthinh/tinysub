/**
 * Unidirectional architecture rules for TinySub Extension (`pnpm arch`):
 *   domain -> engine -> extension | ui
 * React is restricted strictly to src/ui/ so background, offscreen, worker,
 * and the IIFE content-overlay remain lightweight with zero UI framework overhead.
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'No circular dependencies (including type-only).',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-is-pure-ts',
      comment: 'src/domain/ must remain pure TypeScript with zero imports from engine/, extension/, or ui/.',
      severity: 'error',
      from: { path: '^src/domain/' },
      to: { path: '^src/(engine|extension|ui)/' },
    },
    {
      name: 'no-react-outside-ui',
      comment: 'Only src/ui/ may import react, react-dom, or lucide-react.',
      severity: 'error',
      from: { path: '^src/(domain|engine|extension)/' },
      to: { path: '^node_modules/(react|react-dom|lucide-react)(/|$)' },
    },
    {
      name: 'engine-no-extension-or-ui',
      comment: 'src/engine/ may import only domain/, never extension/ or ui/.',
      severity: 'error',
      from: { path: '^src/engine/' },
      to: { path: '^src/(extension|ui)/' },
    },
    {
      name: 'no-cross-extension-ui',
      comment: 'src/extension/ and src/ui/ communicate via chrome.runtime messages, never direct imports.',
      severity: 'error',
      from: { path: '^src/extension/' },
      to: { path: '^src/ui/' },
    },
    {
      name: 'no-cross-ui-extension',
      comment: 'src/ui/ must not import src/extension/ internals directly.',
      severity: 'error',
      from: { path: '^src/ui/' },
      to: { path: '^src/extension/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['__tests__', '\\.spec\\.tsx?$'] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
