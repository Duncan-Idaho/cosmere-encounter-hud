// Le module démarré sans le module d'essai du banc (tests/e2e/init/).
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig(base, {
  testDir: 'tests/e2e/init',
  testIgnore: [],
  globalSetup: './tests/e2e/init/global-setup.ts',
  outputDir: 'test-results/init',
});
