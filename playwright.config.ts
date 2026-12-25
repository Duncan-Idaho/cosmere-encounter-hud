import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // Ont leur configuration : l'essai d'une release publiée, et le monde réaliste (modules de règles).
  testIgnore: ['release/**', 'realistic/**', 'init/**'],
  // L'instance vient du service de bancs (tests/e2e/kit/BANCS.md).
  globalSetup: './tests/e2e/global-setup.ts',
  // Un seul monde partagé : les essais passent un par un.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  // L'avancement va au service de bancs (sans effet quand l'instance n'est pas la sienne).
  reporter: [['list'], ['./tests/e2e/kit/reporter.mjs']],
  outputDir: 'test-results',
  use: {
    // Un clic bloqué échoue vite, au lieu d'attendre la limite de l'essai.
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Le canevas sur la carte graphique du poste : sans écran, Chromium le dessine en logiciel, bien plus lentement.
    launchOptions:
      process.platform === 'win32'
        ? {
            args: [
              '--use-angle=d3d11',
              '--enable-gpu',
              '--ignore-gpu-blocklist',
              '--enable-gpu-rasterization',
            ],
          }
        : {},
  },
});
