import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}', 'bench/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    files: ['bench/**/*.mjs'],
    languageOptions: {
      globals: Object.fromEntries(
        ['process', 'console', 'fetch', 'Buffer', 'URL', 'setTimeout'].map((name) => [name, 'readonly']),
      ),
    },
  },
  {
    files: ['src/**/*.tsx'],
    ignores: ['src/ui/components/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXOpeningElement[name.name="select"]',
          message: 'Use <Select> from src/ui/components/select instead of raw <select>.',
        },
        {
          selector: 'JSXOpeningElement[name.name="input"]',
          message: 'Use <SearchInput> (or a shared input in src/ui/components/) instead of raw <input>.',
        },
        {
          selector: 'JSXOpeningElement[name.name="button"]',
          message: 'Use <Button> from src/ui/components/button instead of raw <button>.',
        },
      ],
    },
  },
];
