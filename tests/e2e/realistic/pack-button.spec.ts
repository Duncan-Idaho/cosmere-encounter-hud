// Le bouton pack disparaît dès qu'un acteur a un pack, de quelque origine qu'il vienne : packs du
// système ou du Handbook, ouverts ou restés fermés. Rien des modules n'est écrit ici que des noms.
import { expect, test } from '../fixtures';
import { marquer } from '../kit/foundry.mjs';
import { openHud, packButton } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

const ACTOR = 'Sans pack';

for (const compendium of ['cosmere-rpg.actions', `cosmere-rpg-${UNIVERSE}-handbook.actions`]) {
  test(`après un pack de ${compendium}, plus de bouton`, async ({ gm, marque }) => {
    await gm.evaluate(
      (data) => Actor.create(data),
      marquer({ name: ACTOR, type: 'adversary' }, marque),
    );
    const hud = await openHud(gm, REALISTIC.hero);
    await gm.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), ACTOR);
    await expect(packButton(hud)).toHaveCount(1);

    await gm.evaluate(
      async ({ name, compendium }) => {
        const documents = await game.packs.get(compendium).getDocuments();
        const pack = documents.find((i: any) => i.name === 'Common Actions Pack');
        await game.actors.getName(name).createEmbeddedDocuments('Item', [pack]);
      },
      { name: ACTOR, compendium },
    );

    await expect(packButton(hud)).toHaveCount(0);
  });
}

test('les personnages du monde réaliste ont leur pack : pas de bouton', async ({ gm }) => {
  for (const name of [REALISTIC.hero, REALISTIC.radiant]) {
    const hud = await openHud(gm, name);
    await expect(hud.locator('.player-name')).toHaveText(name);
    await expect(packButton(hud)).toHaveCount(0);
  }
});
