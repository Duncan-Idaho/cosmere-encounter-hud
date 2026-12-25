// Monde laissé à l'humain (`npm run demo`, `demo:vierge`) : le service de bancs efface ses instances, celle-ci est donc
// lancée ici (instance.ts). Instance de test neuve, modules de règles téléchargés depuis la source, monde peuplé par
// script. DEMO_UNIVERSE choisit l'univers (demo.ts). DEMO_SANS_MODULE=1 : le module n'est ni lié ni
// activé (`npm run demo:vierge`), l'humain l'installe lui-même par son manifeste.
// DEMO_ENCOUNTERS_MANIFEST : manifeste d'un Advanced Encounters à installer à la place de l'amont
// (le fork, #91). DEMO_HUD_MANIFEST : notre module installé par son manifeste (une release publiée), au
// lieu du lien vers dist/. DEMO_LINK_MODULES : dossiers de modules à lier en plus et à activer,
// séparés par « ; » (le module d'essai de l'API du fork).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { universeModules } from '../content';
import { DEMO, MODULE_ID } from '../demo';
import { INSTANCE_NAME, startInstance } from '../instance';
import { activerModules, assurerUtilisateur, connecter, quitter } from '../kit/foundry.mjs';
import { installModules, type ManifestModule } from '../premium';
import { CES_VERSION, FORK_VERSION } from '../packages';
import { UNIVERSE } from './demo';
import { seedStormlight } from './seed';
import { seedMistborn } from './seed-mistborn';

const WORLD = 'demo';
const SANS_MODULE = process.env.DEMO_SANS_MODULE === '1';
// La pré-version d'Advanced Encounters que le module exige, à défaut d'une autre.
const ENCOUNTERS_MANIFEST =
  process.env.DEMO_ENCOUNTERS_MANIFEST ??
  `https://github.com/Duncan-Idaho/cosmere-advanced-encounters/releases/download/release-${FORK_VERSION}/module.json`;
const CES_MANIFEST = `https://github.com/Duncan-Idaho/cosmere-enhanced-system/releases/download/v${CES_VERSION}/module.json`;
const HUD_MANIFEST = process.env.DEMO_HUD_MANIFEST;
const LINKED = (process.env.DEMO_LINK_MODULES ?? '').split(';').filter(Boolean);
const linkedId = (dir: string): string =>
  (JSON.parse(readFileSync(path.join(dir, 'module.json'), 'utf8')) as { id: string }).id;

export default async function globalSetup(): Promise<() => void> {
  const modules = universeModules(UNIVERSE);
  const linkDist = !SANS_MODULE && !HUD_MANIFEST;
  const instance = await startInstance([...(linkDist ? ['dist'] : []), ...LINKED], WORLD);

  try {
    // Lue par les fixtures du kit, dans les processus des essais.
    process.env.FOUNDRY_BANCS_INSTANCE = instance.url;
    const browser = await chromium.launch();
    try {
      const byManifest: ManifestModule[] = [
        { id: 'cosmere-enhanced-system', manifest: CES_MANIFEST },
        { id: 'cosmere-advanced-encounters', manifest: ENCOUNTERS_MANIFEST },
      ];
      if (HUD_MANIFEST && !SANS_MODULE) byManifest.push({ id: MODULE_ID, manifest: HUD_MANIFEST });
      await installModules(browser, instance.url, modules, WORLD, byManifest);
      const gm = await connecter(browser, instance.url, DEMO.gm);
      await activerModules(gm.page, [
        'enhancedcombathud',
        'cosmere-enhanced-system',
        'cosmere-advanced-encounters',
        ...(SANS_MODULE ? [] : [MODULE_ID]),
        ...modules,
        ...LINKED.map(linkedId),
      ]);
      await assurerUtilisateur(gm.page, DEMO.player);
      if (UNIVERSE === 'mistborn') await seedMistborn(gm.page);
      else await seedStormlight(gm.page);
      await quitter(gm);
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
