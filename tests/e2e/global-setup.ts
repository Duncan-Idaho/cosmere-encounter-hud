// Lance l'instance, crée le monde de démonstration ; la fonction rendue arrête l'instance.
import { chromium } from '@playwright/test';
import { DEMO } from './demo';
import { join, leave } from './foundry';
import { fetchQuench, startInstance } from './instance';
import { enableModules, seedWorld } from './seed';

export default async function globalSetup(): Promise<() => void> {
  // dist/ : le module construit (`npm run build`, fait par `npm run test:e2e`).
  const modules = ['dist', await fetchQuench(), 'tests/e2e/quench-module'];
  const instance = await startInstance(modules);
  const stop = () => {
    if (process.env.E2E_KEEP) {
      console.log(`Instance laissée en marche (E2E_KEEP) : ${instance.url}`);
    } else {
      instance.stop();
    }
  };

  try {
    // Lu par la configuration dans les processus des essais.
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const gm = await join(browser, instance.url, DEMO.gm);
      await enableModules(gm.page);
      await seedWorld(gm.page);
      await leave(gm);
    } finally {
      await browser.close();
    }
  } catch (error) {
    // Déboguer une mise en place ratée : E2E_KEEP laisse aussi le serveur en marche.
    stop();
    throw error;
  }
  return stop;
}
