// Essais avec les modules de règles installés sur le poste (contenu sous licence, hors du dépôt).
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig({
  ...base,
  testDir: 'tests/e2e/rules',
  testIgnore: [],
  globalSetup: './tests/e2e/rules/global-setup.ts',
  // Les traces montrent du contenu sous licence : elles restent sur le poste (test-results/ est ignoré).
});
