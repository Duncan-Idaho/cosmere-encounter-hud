// Installe le module publié comme le ferait un utilisateur : l'URL du manifeste, dans l'écran de configuration.
//   MANIFEST_URL=https://github.com/<dépôt>/releases/download/<tag>/module.json npm run test:release
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEMO, MODULE_ID, MODULES, TEST_MODULE_ID } from '../demo';
import { instanceFolder, startInstance } from '../instance';
import { activerModules, assurerUtilisateur, connecter, quitter, VUE } from '../kit/foundry.mjs';
import { seedWorld } from '../seed';
import { expect, test } from '@playwright/test';
import { CES_VERSION } from '../packages';

const manifestUrl = process.env.MANIFEST_URL;
const CES_MANIFEST = `https://github.com/Duncan-Idaho/cosmere-enhanced-system/releases/download/v${CES_VERSION}/module.json`;

test('le module s’installe par l’URL de son manifeste et ouvre le HUD', async ({ browser }) => {
  expect(manifestUrl, 'MANIFEST_URL : l’adresse du module.json à installer').toBeTruthy();
  const published = (await (await fetch(manifestUrl!)).json()) as { version: string };

  const instance = await startInstance([]);
  try {
    const folder = path.join(instanceFolder(), 'donnees', 'Data', 'modules', MODULE_ID);
    expect(existsSync(folder), 'instance neuve, sans le module').toBe(false);

    // instance.ps1 ouvre un monde ; l'installation se fait dans l'écran de configuration.
    const first = await connecter(browser, instance.url, DEMO.gm);
    await first.page.evaluate(() => void game.shutDown());
    await first.page.waitForURL('**/setup');
    await quitter(first);

    const context = await browser.newContext({ baseURL: instance.url, viewport: VUE });
    const setup = await context.newPage();
    await setup.goto('/setup');
    // Visites guidées et demande de télémétrie recouvrent l'écran d'une instance neuve.
    await setup.getByRole('heading', { name: 'Add-on Modules' }).click();
    // Le socle d'abord : l'instance n'a pas ce module requis, et sa présence évite la demande de dépendances.
    for (const [id, url] of [
      ['cosmere-enhanced-system', CES_MANIFEST],
      [MODULE_ID, manifestUrl!],
    ] as const) {
      await setup.getByRole('button', { name: 'Install Module' }).click();
      const installer = setup.locator('#install-package');
      await installer.locator('input[name="manifestURL"]').fill(url);
      await installer.locator('button[data-action="installUrl"]').click();
      const json = path.join(instanceFolder(), 'donnees', 'Data', 'modules', id, 'module.json');
      await expect.poll(() => existsSync(json), { timeout: 120_000 }).toBe(true);
      await installer.locator('[data-action="close"]').first().click();
      await expect(installer).toHaveCount(0);
    }

    const installed = path.join(folder, 'module.json');
    expect(lstatSync(folder).isSymbolicLink()).toBe(false);
    expect(JSON.parse(readFileSync(installed, 'utf8'))).toMatchObject({
      id: MODULE_ID,
      version: published.version,
    });

    await setup.evaluate(() => game.post({ action: 'launchWorld', world: 'demo' }));
    await expect
      .poll(async () => (await (await fetch(`${instance.url}/api/status`)).json()).active)
      .toBe(true);
    await context.close();

    const gm = await connecter(browser, instance.url, DEMO.gm);
    await activerModules(
      gm.page,
      MODULES.filter((id) => id !== 'quench' && id !== TEST_MODULE_ID),
    );
    await assurerUtilisateur(gm.page, DEMO.player);
    await seedWorld(gm.page);
    await gm.page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
    await expect(gm.page.locator('.extended-combat-hud')).toContainText(DEMO.character);
    expect(gm.erreurs.filter((error) => error.includes(MODULE_ID))).toEqual([]);
    await quitter(gm);
  } finally {
    instance.stop();
  }
});
