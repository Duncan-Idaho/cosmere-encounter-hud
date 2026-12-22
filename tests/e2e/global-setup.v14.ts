// Banc Foundry 14 : le service n'a pas de système Cosmere pour cette génération, l'instance est donc lancée ici
// (instance.ts). La fonction rendue l'arrête.
import { chromium } from '@playwright/test';
import { keepStart } from './bench';
import { DEMO, MODULES } from './demo';
import { startInstance } from './instance';
import { activerModules, assurerUtilisateur, connecter, quitter } from './kit/foundry.mjs';
import { fetchQuench } from './packages';
import { seedWorld } from './seed';

export default async function globalSetup(): Promise<() => void> {
  // dist/ : le module construit (`npm run build`, fait par `npm run test:e2e:v14`).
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
    // Lue par les fixtures du kit, dans les processus des essais.
    process.env.FOUNDRY_BANCS_INSTANCE = instance.url;
    const browser = await chromium.launch();
    try {
      const gm = await connecter(browser, instance.url, DEMO.gm);
      await activerModules(gm.page, MODULES);
      await assurerUtilisateur(gm.page, DEMO.player);
      await seedWorld(gm.page);
      await keepStart(gm.page);
      await quitter(gm);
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
