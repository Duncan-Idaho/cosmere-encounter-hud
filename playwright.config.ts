import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // Ont leur configuration : l'essai d'une release publiée, et le monde réaliste (modules du poste).
  testIgnore: ['release/**', 'realistic/**'],
  globalSetup: './tests/e2e/global-setup.ts',
  // Un seul monde partagé : les essais passent un par un.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    // Posée par global-setup avant le démarrage des processus d'essai.
    baseURL: process.env.E2E_BASE_URL,
    trace: 'retain-on-failure',
  },
});
