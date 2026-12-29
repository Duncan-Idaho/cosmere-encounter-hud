// Mise en place commune aux bancs joués par le service (kit : tests/e2e/kit/BANCS.md).
import type { Page } from '@playwright/test';
import { DEMO, MODULE_ID, MODULES, TEST_MODULE_ID } from './demo';
import { miseEnPlace } from './kit/mise-en-place.mjs';
import { fetchQuench, required } from './packages';

/**
 * L'instance sert la dernière release du fork et du socle : au moins la version qu'exige notre module.json. Le socle
 * servi doit garder les effets de son compendium.
 */
async function checkDependencies(page: Page): Promise<void> {
  const minimums = ['cosmere-advanced-encounters', 'cosmere-enhanced-system'].map(
    (id) => [id, required(id).minimum] as const,
  );
  const { versions, tooOld, effects } = await page.evaluate(async (minimums) => {
    const tooOld = minimums
      .map(([id, minimum]) => ({ id, minimum, version: game.modules.get(id).version as string }))
      .filter(({ minimum, version }) => foundry.utils.isNewerVersion(minimum, version));
    let effects = 0;
    for (const pack of game.packs) {
      if (pack.metadata.packageName !== 'cosmere-enhanced-system') continue;
      for (const document of await pack.getDocuments()) effects += document.effects?.size ?? 0;
    }
    return {
      versions: `Foundry ${game.version}, système ${game.system.version}, Argon ${game.modules.get('enhancedcombathud').version}`,
      tooOld,
      effects,
    };
  }, minimums);
  console.log(`[banc] ${versions}, ${effects} effets dans les compendiums du socle`);
  for (const { id, minimum, version } of tooOld) {
    throw new Error(`${id} ${version} actif, ${minimum} au moins attendu`);
  }
  if (!effects) throw new Error('Cosmere Enhanced System : compendiums sans effets');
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
      await checkDependencies(page);
      await seed(page);
      if (testModule) await keepStart(page);
    },
  })();
}
