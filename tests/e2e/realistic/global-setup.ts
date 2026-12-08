// Instance de l'atelier avec les modules de règles du poste, monde peuplé par script.
// DEMO_UNIVERSE choisit l'univers (demo.ts).
import path from 'node:path';
import { chromium } from '@playwright/test';
import { MODULES_DIR, requireUniverse, stageModules } from '../content';
import { DEMO, MODULE_ID } from '../demo';
import { join, leave } from '../foundry';
import { INSTANCE_NAME, startInstance } from '../instance';
import { enableModules, seedWorld } from '../seed';
import { UNIVERSE } from './demo';
import { seedStormlight } from './seed';

export default async function globalSetup(): Promise<() => void> {
  const scan = requireUniverse(MODULES_DIR, UNIVERSE);
  for (const { folder, reason } of scan.broken) {
    console.warn(`Module écarté (copie incomplète) : ${folder} : ${reason}`);
  }
  // Hors du dépôt (contenu sous licence), et hors de la copie du poste, que Foundry modifierait.
  const staging = path.join(
    process.env.LOCALAPPDATA!,
    'foundry-atelier',
    'hud',
    'modules',
    INSTANCE_NAME,
  );
  const instance = startInstance(() => ['dist', ...stageModules(scan.usable, staging)]);

  try {
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const gm = await join(browser, instance.url, DEMO.gm);
      await enableModules(gm.page, [
        'enhancedcombathud',
        'cosmere-advanced-encounters',
        MODULE_ID,
        ...scan.usable.map((m) => m.id),
      ]);
      // Mistborn : modules liés et monde de base, en attendant son script de peuplement.
      if (UNIVERSE === 'stormlight') await seedStormlight(gm.page);
      else await seedWorld(gm.page);
      await leave(gm);
    } finally {
      await browser.close();
    }
  } catch (error) {
    instance.stop();
    throw error;
  }

  return () => {
    if (process.env.E2E_KEEP) {
      console.log(
        `\nInstance « ${INSTANCE_NAME} » laissée en marche : ${instance.url}/join\n` +
          `Utilisateurs sans mot de passe : ${DEMO.gm}, ${DEMO.player}.\n`,
      );
    } else {
      instance.stop();
    }
  };
}
