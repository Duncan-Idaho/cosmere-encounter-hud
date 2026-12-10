// `npm run demo:vierge` : le monde réaliste de `npm run demo`, sans notre module (ni lié ni activé).
// Le module s'installe ensuite à la main, par l'URL de son manifeste (étape 1 de la recette).
import { defineConfig } from '@playwright/test';
import demo from './playwright.demo.config';

// Lues par global-setup, importé après cette configuration.
process.env.DEMO_SANS_MODULE = '1';

export default defineConfig(demo);
