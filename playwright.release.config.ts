// Essai d'une release publiée : une instance neuve l'installe par l'URL de son manifeste.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e/release',
  workers: 1,
  timeout: 300_000,
  expect: { timeout: 60_000 },
  reporter: 'list',
  outputDir: 'test-results',
  use: { trace: 'retain-on-failure', actionTimeout: 30_000, navigationTimeout: 90_000 },
});
