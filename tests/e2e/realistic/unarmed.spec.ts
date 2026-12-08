// L'attaque à mains nues de chaque origine (packs du système, packs du Handbook de l'univers) est
// dans le panneau des frappes, et là seulement. Rien des modules n'est écrit ici que des noms.
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { openHud, packButton, panel } from '../hud';
import { DEMO } from '../demo';
import { UNIVERSE } from './demo';

const ACTOR = 'Mains nues';
const HANDBOOK = `cosmere-rpg-${UNIVERSE}-handbook.actions`;
const SYSTEM = 'cosmere-rpg.actions';
const PACKS = ['Basic Actions Pack', 'Common Actions Pack'];

// Le monde est partagé.
test.afterEach(async ({ gm }) => {
  await gm.evaluate(async (name) => game.actors.getName(name)?.delete(), ACTOR);
});

/** Ajoute les deux packs d'un compendium, et attend que le système les ait ouverts. */
async function grant(page: Page, compendium: string): Promise<void> {
  await page.evaluate(
    async ({ actorName, compendium, names }) => {
      const actor =
        game.actors.getName(actorName) ??
        (await Actor.create({ name: actorName, type: 'character' }));
      const documents = await game.packs.get(compendium).getDocuments();
      for (const name of names) {
        await actor.createEmbeddedDocuments('Item', [documents.find((i: any) => i.name === name)]);
        const limit = Date.now() + 30_000;
        let count = -1;
        // Pack retiré, puis un nombre d'objets qui ne bouge plus.
        while (actor.items.some((i: any) => i.name === name) || count !== actor.items.size) {
          if (Date.now() > limit) throw new Error(`${name} resté fermé`);
          count = actor.items.size;
          await new Promise((resolve) => setTimeout(resolve, 1_000));
        }
      }
    },
    { actorName: ACTOR, compendium, names: PACKS },
  );
}

/** Ouvre le HUD et vérifie la place de chaque attaque à mains nues ; rend leurs identifiants. */
async function unarmedInStrikesOnly(page: Page): Promise<string[]> {
  const unarmed = await page.evaluate(
    (name) =>
      game.actors
        .getName(name)
        .actions.filter((a: any) => a.name === 'Unarmed Attack')
        .map((a: any) => ({ id: a.system.id as string, uuid: a.uuid as string })),
    ACTOR,
  );
  const hud = await openHud(page, ACTOR);
  for (const { uuid } of unarmed) {
    const button = `[data-uuid="${uuid}"]`;
    await expect(panel(hud, 'Strikes').locator(button)).toHaveCount(1);
    await expect(hud.locator(button)).toHaveCount(1);
  }
  return unarmed.map((a: { id: string }) => a.id).sort();
}

test('packs du système', async ({ gm }) => {
  await grant(gm, SYSTEM);
  expect(await unarmedInStrikesOnly(gm)).toEqual(['unarmed-attack']);
});

test('packs du Handbook', async ({ gm }) => {
  await grant(gm, HANDBOOK);
  // Le Stormlight Handbook lui donne son propre identifiant.
  expect(await unarmedInStrikesOnly(gm)).toEqual([
    UNIVERSE === 'stormlight' ? 'unarmed' : 'unarmed-attack',
  ]);
});

/**
 * Le bouton pack, utilisé depuis `page` sur un personnage équipé par le Handbook à qui manque une
 * action (sans quoi il est caché) : ceux du Handbook sont proposés, et l'attaque à mains nues reste
 * seule.
 */
async function useButton(gm: Page, page: Page, name: string, capture?: string): Promise<void> {
  await page.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
  await grant(gm, HANDBOOK);
  const owned = () =>
    gm.evaluate(
      (actor) =>
        game.actors
          .getName(actor)
          .actions.map((a: any) => a.system.id as string)
          .sort(),
      ACTOR,
    );
  const before = await owned();
  await gm.evaluate(
    async ({ actorName, user }) => {
      const actor = game.actors.getName(actorName);
      await actor.update({ [`ownership.${game.users.getName(user).id}`]: 3 });
      await actor.actions.find((a: any) => a.system.id === 'dodge').delete();
    },
    { actorName: ACTOR, user: DEMO.player },
  );

  const hud = await openHud(page, ACTOR);
  await packButton(hud).click();
  await expect(page.locator('dialog button[data-action$="-actions-pack"]')).toHaveText(PACKS);
  if (capture) await page.screenshot({ path: capture });
  await page.locator('dialog button', { hasText: name }).click();

  // L'action retirée revient, sans doublon, et le pack ne reste pas parmi les objets.
  await expect.poll(owned).toEqual(before);
  const closed = () =>
    gm.evaluate(
      ({ actor, pack }) =>
        game.actors.getName(actor).items.filter((i: any) => i.name === pack).length as number,
      { actor: ACTOR, pack: name },
    );
  await expect.poll(closed).toBe(0);
  expect(await unarmedInStrikesOnly(page)).toEqual([
    UNIVERSE === 'stormlight' ? 'unarmed' : 'unarmed-attack',
  ]);
}

for (const name of PACKS) {
  test(`bouton pack après ceux du Handbook : ${name}`, async ({ gm }, info) => {
    await useButton(gm, gm, name, info.outputPath('choix.png'));
  });
}

test('bouton pack après ceux du Handbook, en joueur', async ({ gm, player }) => {
  await useButton(gm, player, PACKS[0]!);
});

// Déposé à la main sur la fiche, un pack du système n'est pas couvert (#40).
test('packs du système après ceux du Handbook, déposés sur la fiche', async ({ gm }, info) => {
  await grant(gm, HANDBOOK);
  await grant(gm, SYSTEM);
  const ids = await unarmedInStrikesOnly(gm);
  // Le système reconnaît les doublons par l'identifiant : deux identifiants, deux actions.
  expect(ids).toEqual(
    UNIVERSE === 'stormlight' ? ['unarmed', 'unarmed-attack'] : ['unarmed-attack'],
  );
  await gm.screenshot({ path: info.outputPath('frappes.png') });
});
