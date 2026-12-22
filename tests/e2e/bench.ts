// Mise en place commune aux bancs joués par le service (kit : tests/e2e/kit/BANCS.md).
import type { Page } from '@playwright/test';
import { DEMO, MODULE_ID, MODULES, TEST_MODULE_ID } from './demo';
import { miseEnPlace } from './kit/mise-en-place.mjs';
import { fetchPackage, fetchQuench, FORK_VERSION } from './packages';

/** `E2E_ENCOUNTERS=upstream` garde l'Advanced Encounters de l'instance, l'amont, au lieu du fork. */
const UPSTREAM = process.env.E2E_ENCOUNTERS === 'upstream';

async function checkEncounters(page: Page): Promise<void> {
  const version = await page.evaluate(
    () => game.modules.get('cosmere-advanced-encounters').version as string,
  );
  if ((version === FORK_VERSION) === UPSTREAM) {
    throw new Error(
      `Advanced Encounters ${version} actif, ${UPSTREAM ? 'amont' : FORK_VERSION} attendu`,
    );
  }
}

/** Le monde est peuplé : la remise à zéro entre deux essais ramènera le combat et les jetons à cet état. */
export async function keepStart(page: Page): Promise<void> {
  await page.evaluate((id) => game.modules.get(id).api.retenirDepart(), TEST_MODULE_ID);
}

/** Réserve un banc, lie et active les modules, peuple le monde ; la fonction rendue libère le banc. */
export async function reserveBench(
  seed: (page: Page) => Promise<void>,
  extraModules: string[] = [],
): Promise<() => Promise<void>> {
  // Avant la réservation : une place ne s'occupe pas à télécharger.
  const links = [
    'dist',
    'tests/e2e/quench-module',
    await fetchQuench(),
    ...(UPSTREAM ? [] : [await fetchPackage('fork')]),
  ];
  return miseEnPlace({
    module: MODULE_ID,
    liens: links,
    modules: [...MODULES, ...extraModules],
    joueurs: [DEMO.player],
    preparer: async (page) => {
      await checkEncounters(page);
      await seed(page);
      await keepStart(page);
    },
  })();
}
