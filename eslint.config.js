import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'supabase'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, prettier],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // All database access goes through the data-access layer in src/lib/api.
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='rpc']",
          message: 'Call Supabase RPCs only from src/lib/api.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@supabase/supabase-js', allowTypeImports: true, message: 'Use src/lib/api instead.' },
          ],
          patterns: [{ group: ['@/lib/supabase', '**/lib/supabase'], message: 'Use src/lib/api instead.' }],
        },
      ],
    },
  },
  {
    files: ['src/lib/api/**/*.ts', 'src/lib/supabase.ts'],
    rules: { 'no-restricted-syntax': 'off', 'no-restricted-imports': 'off' },
  },
  {
    files: ['vite.config.ts', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
);
