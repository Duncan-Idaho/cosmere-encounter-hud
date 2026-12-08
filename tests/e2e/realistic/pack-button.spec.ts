// Le bouton pack disparaît dès qu'un acteur a un pack, de quelque origine qu'il vienne : packs du
// système ou du Handbook, ouverts ou restés fermés. Rien des modules n'est écrit ici que des noms.
import { expect, test } from '../fixtures';
import { openHud, packButton } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

const ACTOR = 'Sans pack';

test.afterEach(async ({ gm }) => {
  await gm.evaluate(async (name) => game.actors.getName(name)?.delete(), ACTOR);
});

for (const compendium of ['cosmere-rpg.actions', `cosmere-rpg-${UNIVERSE}-handbook.actions`]) {
  test(`après un pack de ${compendium}, plus de bouton`, async ({ gm }) => {
    await gm.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
    await gm.evaluate((name) => Actor.create({ name, type: 'adversary' }), ACTOR);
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
  await gm.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
  for (const name of [REALISTIC.hero, REALISTIC.radiant]) {
    const hud = await openHud(gm, name);
    await expect(hud.locator('.player-name')).toHaveText(name);
    await expect(packButton(hud)).toHaveCount(0);
  }
});
