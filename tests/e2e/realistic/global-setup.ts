// Instance de l'atelier neuve, modules de règles téléchargés depuis la source, monde peuplé par
// script. DEMO_UNIVERSE choisit l'univers (demo.ts). DEMO_SANS_MODULE=1 : le module n'est ni lié ni
// activé (`npm run demo:vierge`), l'humain l'installe lui-même par son manifeste.
// DEMO_ENCOUNTERS_MANIFEST : manifeste d'un Advanced Encounters à installer à la place de l'amont
// (le fork, #91). DEMO_HUD_MANIFEST : notre module installé par son manifeste (une pré-release), au
// lieu du lien vers dist/. DEMO_LINK_MODULES : dossiers de modules à lier en plus et à activer,
// séparés par « ; » (le module d'essai de l'API du fork).
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
const HUD_MANIFEST = process.env.DEMO_HUD_MANIFEST;
const LINKED = (process.env.DEMO_LINK_MODULES ?? '').split(';').filter(Boolean);
const linkedId = (dir: string): string =>
  (JSON.parse(readFileSync(path.join(dir, 'module.json'), 'utf8')) as { id: string }).id;

export default async function globalSetup(): Promise<() => void> {
  const modules = universeModules(UNIVERSE);
  const linkDist = !SANS_MODULE && !HUD_MANIFEST;
  const instance = startInstance([...(linkDist ? ['dist'] : []), ...LINKED], WORLD);

  try {
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const byManifest: ManifestModule[] = ENCOUNTERS_MANIFEST
        ? [{ id: 'cosmere-advanced-encounters', manifest: ENCOUNTERS_MANIFEST }]
        : [];
      if (HUD_MANIFEST && !SANS_MODULE) byManifest.push({ id: MODULE_ID, manifest: HUD_MANIFEST });
      await installModules(browser, instance.url, modules, WORLD, byManifest);
      const gm = await join(browser, instance.url, DEMO.gm);
      await enableModules(gm.page, [
        'enhancedcombathud',
        'cosmere-advanced-encounters',
        ...(SANS_MODULE ? [] : [MODULE_ID]),
        ...modules,
        ...LINKED.map(linkedId),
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
