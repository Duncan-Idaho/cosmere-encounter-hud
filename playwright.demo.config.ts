// `npm run demo` : crée le monde réaliste, le vérifie et laisse l'instance en marche (recette).
// Sa propre instance : le service de bancs efface les siennes.
import { defineConfig } from '@playwright/test';
import stormlight from './playwright.stormlight.config';

// Lues par global-setup, importé après cette configuration.
process.env.E2E_KEEP ??= '1';
process.env.E2E_INSTANCE ??= 'hud-demo';

export default defineConfig(stormlight, {
  testMatch: ['world.spec.ts', 'mistborn-world.spec.ts'],
  globalSetup: './tests/e2e/realistic/global-setup.demo.ts',
  reporter: 'list',
});
