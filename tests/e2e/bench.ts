// Mise en place commune aux bancs joués par le service (kit : tests/e2e/kit/BANCS.md).
import type { Page } from '@playwright/test';
import { DEMO, MODULE_ID, MODULES, TEST_MODULE_ID } from './demo';
import { miseEnPlace } from './kit/mise-en-place.mjs';
import { CES_VERSION, fetchCes, fetchPackage, fetchQuench, FORK_VERSION } from './packages';

async function checkEncounters(page: Page): Promise<void> {
  const versions = await page.evaluate(
    () =>
      `Foundry ${game.version}, système ${game.system.version}, Argon ${game.modules.get('enhancedcombathud').version}`,
  );
  console.log(`[banc] ${versions}`);
  const version = await page.evaluate(
    () => game.modules.get('cosmere-advanced-encounters').version as string,
  );
  if (version !== FORK_VERSION) {
    throw new Error(`Advanced Encounters ${version} actif, ${FORK_VERSION} attendu`);
  }
  const ces = await page.evaluate(
    () => game.modules.get('cosmere-enhanced-system').version as string,
  );
  if (ces !== CES_VERSION) {
    throw new Error(`Cosmere Enhanced System ${ces} actif, ${CES_VERSION} attendu`);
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
  {
    generation = '13',
    extraLinks = [],
    testModule = true,
  }: { generation?: string; extraLinks?: string[]; testModule?: boolean } = {},
): Promise<() => Promise<void>> {
  // Avant la réservation : une place ne s'occupe pas à télécharger.
  const links = [
    'dist',
    ...(testModule ? ['tests/e2e/quench-module', await fetchQuench()] : []),
    await fetchPackage('fork'),
    await fetchCes(generation),
    ...extraLinks,
  ];
  return miseEnPlace({
    module: MODULE_ID,
    generation,
    liens: links,
    modules: [...MODULES, ...extraModules].filter(
      (id) => testModule || (id !== 'quench' && id !== TEST_MODULE_ID),
    ),
    joueurs: [DEMO.player],
    preparer: async (page) => {
      await checkEncounters(page);
      await seed(page);
      if (testModule) await keepStart(page);
    },
  })();
}
