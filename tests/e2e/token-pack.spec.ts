// Jeton non lié (réglage des adversaires importés) : le système n'y ouvre pas les packs d'actions.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { marquer } from './kit/foundry.mjs';
import { packButton, panel } from './hud';

const NAME = 'Adversaire non lié';

/** Un adversaire neuf et son jeton non lié, sur une scène à part ; rend l'uuid de son acteur. */
function createToken(gm: Page, marque: string): Promise<string> {
  return gm.evaluate(
    async ({ name, flags }) => {
      const actor = await Actor.create({ name, type: 'adversary', flags });
      const scene = await Scene.create({ name, width: 1000, height: 1000, flags });
      const [token] = await scene.createEmbeddedDocuments('Token', [
        { name, actorId: actor.id, actorLink: false },
      ]);
      return token.actor.uuid as string;
    },
    marquer({ name: NAME }, marque),
  );
}

const items = (gm: Page, uuid: string) =>
  gm.evaluate(
    async (id) => (await fromUuid(id)).items.map((i: any) => i.system.id as string).sort(),
    uuid,
  );

test('un pack ajouté à un jeton non lié accorde ses actions et se retire', async ({
  gm,
  marque,
}) => {
  const uuid = await createToken(gm, marque);
  // Le geste de la fiche au dépôt.
  await gm.evaluate(async (id) => {
    const documents = await game.packs.get('cosmere-rpg.actions').getDocuments();
    const pack = documents.find((i: any) => i.system.id === 'common-actions-pack');
    await (await fromUuid(id)).createEmbeddedDocuments('Item', [pack]);
  }, uuid);

  await expect.poll(() => items(gm, uuid)).toContain('dodge');
  await expect.poll(() => items(gm, uuid)).not.toContain('common-actions-pack');
  expect(await items(gm, uuid)).toHaveLength(9);
});

test('le bouton pack du HUD donne des actions visibles à un jeton non lié', async ({
  gm,
  marque,
}) => {
  const uuid = await createToken(gm, marque);
  await gm.evaluate(async (id) => ui.ARGON.bind(await fromUuid(id)), uuid);
  const hud = gm.locator('.extended-combat-hud');
  await packButton(hud).click();
  await gm.locator('dialog button[data-action="basic-actions-pack"]').click();

  // Les 18 actions de base, et les 3 que le socle donne avec ce pack.
  await expect.poll(() => items(gm, uuid)).toHaveLength(21);
  await expect(panel(hud, '1 action')).toBeVisible();
  await expect(panel(hud, 'Reaction')).toBeVisible();
});
