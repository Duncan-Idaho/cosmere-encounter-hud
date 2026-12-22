// Reactive Strike depuis le HUD (#141) : gestes réels du joueur, hors de son tour et à son tour.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { actionButton, openTokenHud, settled } from './hud';
import { attendreRepos } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';

interface State {
  actions: number;
  reaction: number;
  focus: number;
  rolls: number;
}

/** Le combattant du personnage, hors de son tour (personne n'agit) ou à son tour ; `actions` impose le décompte. */
async function prepare(gm: Page, own: boolean, actions?: number): Promise<void> {
  await gm.evaluate(
    async ({ name, scope, own, actions }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      await combatant.markActivated();
      await game.combat.setCurrentTurnFromCombatant(combatant);
      if (!own) await game.combat.nextTurn();
      const actor = combatant.actor;
      await actor.update({ 'system.resources.foc.value': actor.system.resources.foc.max.value });
      if (actions === undefined) return;
      const groups = foundry.utils.deepClone(
        combatant.getFlag(scope, 'actionsAvailableGroups'),
      ) as any[];
      for (const group of groups) group.remaining = actions;
      await combatant.setFlag(scope, 'actionsAvailableGroups', groups);
    },
    { name: DEMO.character, scope: AE, own, actions },
  );
  expect(await attendreRepos(gm)).toBe(true);
}

async function open(player: Page): Promise<void> {
  await player.evaluate(
    (target) =>
      // Une cible déjà prise : le sélecteur d'Argon ne s'ouvre pas (targeting.spec.ts l'essaie).
      canvas.tokens.placeables
        .find((t: any) => t.name === target)
        .setTarget(true, { releaseOthers: true }),
    DEMO.adversary,
  );
  await openTokenHud(player);
  await settled(player);
}

const state = (gm: Page): Promise<State> =>
  gm.evaluate(
    ({ name, scope }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      const sum = (flag: string) =>
        Object.values<any>(combatant.getFlag(scope, flag) ?? {}).reduce(
          (total, group) => total + group.remaining,
          0,
        );
      return {
        actions: sum('actionsAvailableGroups'),
        reaction: sum('reactionsAvailable'),
        focus: combatant.actor.system.resources.foc.value as number,
        rolls: game.messages.filter((m: any) =>
          m.rolls.some((r: any) => r.constructor.name === 'D20Roll'),
        ).length as number,
      };
    },
    { name: DEMO.character, scope: AE },
  );

const usability = (gm: Page, value: string) =>
  gm.evaluate(([id, v]) => game.settings.set(id!, 'checkActionUsability', v!), [AE, value]);

const weapons = (page: Page) => page.locator('.extended-combat-hud [data-uuid]');
const consume = (page: Page) => page.locator('dialog.item-consume');
const rollDialog = (page: Page) => page.locator('dialog.roll-configuration');
const choice = (page: Page) =>
  page.locator('.application.dialog:has(button[data-action="strike0"])');

const submitRoll = (page: Page) => rollDialog(page).locator('button[data-action="submit"]').click();
const pay = (page: Page) => consume(page).locator('button[data-action="continue"]').click();

test.afterEach(async ({ gm }) => {
  await usability(gm, 'warn');
});

test('hors de son tour, le clic sur l’arme paie Reactive Strike puis frappe', async ({
  gm,
  player,
}) => {
  // « block » et 0 action : seule la réaction peut payer la frappe.
  await prepare(gm, false, 0);
  await usability(gm, 'block');
  await open(player);
  const weapon = weapons(player).first();
  await expect(weapon).toHaveClass(/ceh-reaction/);
  await expect(weapon).not.toHaveClass(/ceh-grayed/);
  await expect(weapon.locator('.ceh-reaction-badge')).toBeVisible();
  const before = await state(gm);
  expect(before).toMatchObject({ actions: 0, reaction: 1 });

  // Dépense annulée dans la fenêtre du système : pas de frappe.
  await weapon.click();
  await consume(player).locator('button[data-action="close"]').click();
  await expect(consume(player)).toHaveCount(0);
  expect(await attendreRepos(player)).toBe(true);
  await expect(rollDialog(player)).toHaveCount(0);
  expect(await state(gm)).toEqual(before);

  await weapon.click();
  await pay(player);
  await submitRoll(player);
  await expect
    .poll(() => state(gm))
    .toEqual({ actions: 0, reaction: 0, focus: before.focus - 1, rolls: before.rolls + 1 });
  // Sans réaction, les frappes sont grisées hors de son tour.
  await expect(weapon).toHaveClass(/ceh-grayed/);
  await expect(weapon).not.toHaveClass(/ceh-reaction/);
});

// Depuis la fiche du joueur, ou par le MJ : ce client-là n'a alors que la frappe réservée par le fork.
for (const by of ['player', 'gm'] as const) {
  test(`Reactive Strike lancée depuis la fiche (${by}) : la frappe reste due`, async ({
    gm,
    player,
  }) => {
    await prepare(gm, false, 0);
    await open(player);
    const before = await state(gm);
    const user = by === 'gm' ? gm : player;

    await user.evaluate((name) => {
      const actor = game.actors.getName(name);
      void actor.useItem(actor.actions.find((a: any) => a.system.id === 'reactive_strike'));
    }, DEMO.character);
    await pay(user);
    await expect.poll(async () => (await state(gm)).reaction).toBe(0);

    const weapon = weapons(player).first();
    await expect(weapon).toHaveClass(/ceh-reaction/);
    await expect(weapon.locator('.ceh-reaction-paid')).toBeVisible();
    await weapon.click();
    await submitRoll(player);
    // Aucune seconde dépense, ni action ni focus.
    await expect
      .poll(() => state(gm))
      .toEqual({ actions: 0, reaction: 0, focus: before.focus - 1, rolls: before.rolls + 1 });
    await expect(weapon).not.toHaveClass(/ceh-reaction/);
  });
}

test('le bouton Reactive Strike demande l’arme, puis frappe', async ({ gm, player }) => {
  await prepare(gm, false, 0);
  await open(player);
  const before = await state(gm);
  const count = await weapons(player).count();
  expect(count).toBeGreaterThan(1);
  const button = actionButton(player.locator('.extended-combat-hud'), 'Reactive Strike');

  // Choix annulé : rien n'est dépensé.
  await button.click();
  await expect(choice(player).locator('button[data-action^="strike"]')).toHaveCount(count);
  await choice(player).locator('button[data-action="cancel"]').click();
  await expect(choice(player)).toHaveCount(0);
  await expect(consume(player)).toHaveCount(0);
  expect(await state(gm)).toEqual(before);

  await button.click();
  await choice(player).locator('button[data-action="strike0"]').click();
  await pay(player);
  await submitRoll(player);
  await expect
    .poll(() => state(gm))
    .toEqual({ actions: 0, reaction: 0, focus: before.focus - 1, rolls: before.rolls + 1 });
});

test('le bouton Strike demande l’arme et ne coûte qu’une action', async ({ gm, player }) => {
  await prepare(gm, true);
  await open(player);
  const before = await state(gm);
  expect(before.actions).toBeGreaterThan(1);
  // À son tour, une arme reste une frappe ordinaire.
  await expect(weapons(player).first()).not.toHaveClass(/ceh-reaction/);

  await player
    .locator('.cosmere-cost-act1 .item-button')
    .filter({ hasText: /^\s*Strike\s*$/ })
    .click();
  await choice(player).locator('button[data-action="strike0"]').click();
  await submitRoll(player);
  await expect
    .poll(() => state(gm))
    .toEqual({ ...before, actions: before.actions - 1, rolls: before.rolls + 1 });
});

test('une seule possibilité : sans demander', async ({ gm, player }) => {
  await prepare(gm, false, 0);
  const equipped = await gm.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const ids = actor.items
      .filter((i: any) => i.type === 'weapon' && i.system.equipped)
      .map((i: any) => i.id as string);
    await actor.updateEmbeddedDocuments(
      'Item',
      ids.map((_id: string) => ({ _id, 'system.equipped': false })),
    );
    return ids;
  }, DEMO.character);
  try {
    await open(player);
    await expect(weapons(player)).toHaveCount(1);
    await actionButton(player.locator('.extended-combat-hud'), 'Reactive Strike').click();
    await pay(player);
    await expect(choice(player)).toHaveCount(0);
    await submitRoll(player);
    await expect.poll(async () => (await state(gm)).reaction).toBe(0);
  } finally {
    await gm.evaluate(
      async ({ name, ids }) => {
        await game.actors.getName(name).updateEmbeddedDocuments(
          'Item',
          ids.map((_id: string) => ({ _id, 'system.equipped': true })),
        );
      },
      { name: DEMO.character, ids: equipped },
    );
  }
});
