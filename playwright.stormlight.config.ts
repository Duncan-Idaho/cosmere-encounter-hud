// Bancs sur le monde réaliste : demandent les modules de règles du poste (voir CLAUDE.md).
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig(base, {
  testDir: 'tests/e2e/realistic',
  testIgnore: [],
  globalSetup: './tests/e2e/realistic/global-setup.ts',
});
