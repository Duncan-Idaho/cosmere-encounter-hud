import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      '.cache/',
      'test-results/',
      'playwright-report/',
      'tests/e2e/lanceur/',
      'tests/e2e/kit/',
      // Copie du kit, telle quelle.
      'tests/e2e/quench-module/repos.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Les bancs pilotent Foundry depuis la page : ses globales ne sont pas typées.
    files: ['tests/e2e/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    files: ['tests/e2e/quench-module/*.js'],
    languageOptions: {
      globals: {
        game: 'readonly',
        Hooks: 'readonly',
        CONFIG: 'readonly',
        ui: 'readonly',
        canvas: 'readonly',
        ChatMessage: 'readonly',
        foundry: 'readonly',
        document: 'readonly',
        MouseEvent: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
);
