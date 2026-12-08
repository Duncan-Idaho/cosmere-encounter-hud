// Jeton non lié (réglage des adversaires importés) : le système n'y ouvre pas les packs d'actions.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { panel } from './hud';

const NAME = 'Adversaire non lié';

/** Un adversaire neuf et son jeton non lié ; rend l'uuid de l'acteur du jeton. */
function createToken(gm: Page): Promise<string> {
  return gm.evaluate(
    async ({ name, scene }) => {
      const actor = await Actor.create({ name, type: 'adversary' });
      const [token] = await game.scenes
        .getName(scene)
        .createEmbeddedDocuments('Token', [{ name, actorId: actor.id, actorLink: false }]);
      return token.actor.uuid as string;
    },
    { name: NAME, scene: DEMO.scene },
  );
}

const items = (gm: Page, uuid: string) =>
  gm.evaluate(
    async (id) => (await fromUuid(id)).items.map((i: any) => i.system.id as string).sort(),
    uuid,
  );

test.afterEach(async ({ gm }) => {
  await gm.evaluate(
    async ({ name, scene }) => {
      const tokens = game.scenes.getName(scene).tokens.filter((t: any) => t.name === name);
      await game.scenes.getName(scene).deleteEmbeddedDocuments(
        'Token',
        tokens.map((t: any) => t.id),
      );
      await game.actors.getName(name)?.delete();
    },
    { name: NAME, scene: DEMO.scene },
  );
});

test('un pack ajouté à un jeton non lié accorde ses actions et se retire', async ({
  gm,
  gmSession,
}) => {
  const uuid = await createToken(gm);
  // Le geste de la fiche au dépôt.
  await gm.evaluate(async (id) => {
    const documents = await game.packs.get('cosmere-rpg.actions').getDocuments();
    const pack = documents.find((i: any) => i.system.id === 'common-actions-pack');
    await (await fromUuid(id)).createEmbeddedDocuments('Item', [pack]);
  }, uuid);

  await expect.poll(() => items(gm, uuid)).toContain('dodge');
  await expect.poll(() => items(gm, uuid)).not.toContain('common-actions-pack');
  expect(await items(gm, uuid)).toHaveLength(9);
  expect(gmSession.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('le bouton pack du HUD donne des actions visibles à un jeton non lié', async ({ gm }) => {
  const uuid = await createToken(gm);
  await gm.evaluate(async (id) => ui.ARGON.bind(await fromUuid(id)), uuid);
  const hud = gm.locator('.extended-combat-hud');
  await panel(hud, 'Action pack').locator('.action-element').click();
  await gm.locator('dialog button[data-action="basic-actions-pack"]').click();

  await expect.poll(() => items(gm, uuid)).toHaveLength(18);
  await expect(panel(hud, '1 action')).toBeVisible();
  await expect(panel(hud, 'Reaction')).toBeVisible();
});
