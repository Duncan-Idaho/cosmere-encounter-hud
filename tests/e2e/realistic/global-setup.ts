// Instance de l'atelier neuve, modules de règles téléchargés depuis la source, monde peuplé par
// script. DEMO_UNIVERSE choisit l'univers (demo.ts). DEMO_SANS_MODULE=1 : le module n'est ni lié ni
// activé (`npm run demo:vierge`), l'humain l'installe lui-même par son manifeste.
// DEMO_ENCOUNTERS_MANIFEST : manifeste d'un Advanced Encounters à installer à la place de l'amont
// (le fork, #91).
import { chromium } from '@playwright/test';
import { universeModules } from '../content';
import { DEMO, MODULE_ID } from '../demo';
import { join, leave } from '../foundry';
import { INSTANCE_NAME, startInstance } from '../instance';
import { installModules, type ManifestModule } from '../premium';
import { enableModules, seedWorld } from '../seed';
import { UNIVERSE } from './demo';
import { seedStormlight } from './seed';

const WORLD = 'demo';
const SANS_MODULE = process.env.DEMO_SANS_MODULE === '1';
const ENCOUNTERS_MANIFEST = process.env.DEMO_ENCOUNTERS_MANIFEST;

export default async function globalSetup(): Promise<() => void> {
  const modules = universeModules(UNIVERSE);
  const instance = startInstance(SANS_MODULE ? [] : ['dist'], WORLD);

  try {
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const byManifest: ManifestModule[] = ENCOUNTERS_MANIFEST
        ? [{ id: 'cosmere-advanced-encounters', manifest: ENCOUNTERS_MANIFEST }]
        : [];
      await installModules(browser, instance.url, modules, WORLD, byManifest);
      const gm = await join(browser, instance.url, DEMO.gm);
      await enableModules(gm.page, [
        'enhancedcombathud',
        'cosmere-advanced-encounters',
        ...(SANS_MODULE ? [] : [MODULE_ID]),
        ...modules,
      ]);
      // Mistborn : modules installés et monde de base, en attendant son script de peuplement.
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
