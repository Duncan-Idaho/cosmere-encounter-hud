// Les infusions d'un vrai Radieux (#166) : le nom de la surge vient des modules de règles.
import { expect, test } from '../fixtures';
import { openHud } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';

test.skip(UNIVERSE !== 'stormlight', 'les surges sont propres à Stormlight');

test('infusions du Radieux : surge nommée', async ({ gm: page }, testInfo) => {
  await page.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const { infusions } = game.modules.get('cosmere-enhanced-system').api;
    const made = await infusions.infuse(actor, { surge: 'grv', into: 'self' });
    if (!made.ok) throw new Error(JSON.stringify(made));
  }, REALISTIC.radiant);
  try {
    const hud = await openHud(page, REALISTIC.radiant);
    const row = hud.locator('.ceh-infusion');
    await expect(row).toHaveCount(1);
    await expect(row.locator('strong')).toHaveText('Gravitation');
    await page.screenshot({ path: testInfo.outputPath('infusions-radieux.png') });
  } finally {
    await page.evaluate(async (name) => {
      const { infusions } = game.modules.get('cosmere-enhanced-system').api;
      for (const { id } of infusions.by(game.actors.getName(name))) await infusions.end(id);
    }, REALISTIC.radiant);
  }
});
