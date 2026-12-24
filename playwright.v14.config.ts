// Le banc principal sur Foundry 14 (tests/e2e/global-setup.v14.ts) : Argon 5, ou Argon 6 avec `E2E_ARGON=6`.
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig(base, {
  globalSetup: './tests/e2e/global-setup.v14.ts',
  outputDir: `test-results/v14-argon${process.env.E2E_ARGON === '6' ? 6 : 5}`,
});
