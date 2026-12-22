// Reactive Strike depuis le HUD (#141, #144) : gestes réels du joueur, hors de son tour et à son tour.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { actionButton, faded, openHud, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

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
  await noFocus(gm);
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
  const count = await weapons(player).and(player.locator('.ceh-reaction')).count();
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

/** Les portées données au sélecteur de cibles d'Argon par le bouton d'un objet (`system.id`). */
const ranges = (page: Page, id: string) =>
  page.evaluate(
    (systemId) =>
      ui.ARGON.components.main
        .flatMap((panel: any) => panel.buttons ?? [])
        .find((button: any) => button.item?.system.id === systemId).ranges as object,
    id,
  );

/** Les armes du compendium du système, tenues par un acteur, avec la marque du kit. */
const give = (gm: Page, actor: string, ids: string[], marque: string) =>
  gm.evaluate(
    async ({ actor, ids, mark }) => {
      const pack = await game.packs.get('cosmere-rpg.items').getDocuments();
      const actions = await game.packs.get('cosmere-rpg.actions').getDocuments();
      const data = ids.map((id: string) => {
        const source = [...pack, ...actions].find((i: any) => i.system.id === id).toObject();
        if (source.type === 'weapon') source.system.equipped = true;
        return foundry.utils.mergeObject(source, mark);
      });
      await game.actors.getName(actor).createEmbeddedDocuments('Item', data);
    },
    { actor, ids, mark: marquer({}, marque) },
  );

test('arc, hache et mains nues : l’arc est exclu, la hache donne son allonge', async ({
  gm,
  player,
  marque,
}) => {
  await give(gm, DEMO.character, ['longbow'], marque);
  await prepare(gm, false);
  await open(player);
  const button = (name: string) => weapons(player).filter({ hasText: name });
  const [axe, bow, unarmed] = [button('Axe'), button('Longbow'), button('Unarmed')];
  await expect(axe).toHaveClass(/ceh-reaction/);
  await expect(unarmed).toHaveClass(/ceh-reaction/);
  await expect(bow).toHaveClass(/ceh-grayed/);
  await expect(bow).not.toHaveClass(/ceh-reaction/);

  expect(await ranges(player, 'axe')).toEqual({ normal: 5, long: null });
  const tooltip = player.locator('#tooltip .ech-tooltip');
  await axe.hover();
  await faded(tooltip);
  await expect(tooltip).toContainText('5 ft');
  await expect(tooltip).not.toContainText('20 / 60 ft');
  await player.mouse.move(800, 100);

  await actionButton(player.locator('.extended-combat-hud'), 'Reactive Strike').click();
  await expect(choice(player)).toContainText('Axe');
  await expect(choice(player)).toContainText('Unarmed');
  await expect(choice(player)).not.toContainText('Longbow');
  await choice(player).locator('button[data-action="cancel"]').click();

  // À son tour : rien ne change, ni l'arc ni la portée de jet ; Strike propose tout.
  await prepare(gm, true);
  await settled(player);
  await expect(bow).not.toHaveClass(/ceh-grayed/);
  await expect(axe).not.toHaveClass(/ceh-reaction/);
  expect(await ranges(player, 'axe')).toEqual({ normal: 20, long: 60 });
  await axe.hover();
  await faded(tooltip);
  await expect(tooltip).toContainText('20 / 60 ft');
  await player.mouse.move(800, 100);
  await player
    .locator('.cosmere-cost-act1 .item-button')
    .filter({ hasText: /^\s*Strike\s*$/ })
    .click();
  await expect(choice(player)).toContainText('Longbow');
  await choice(player).locator('button[data-action="cancel"]').click();
});

test('rien de permis : Reactive Strike le dit et ne dépense rien', async ({ gm, marque }) => {
  const name = 'Archer sans mains nues';
  await gm.evaluate(
    (data) => Actor.create(data),
    marquer({ name, type: 'character', system: { resources: { foc: { value: 2 } } } }, marque),
  );
  await give(gm, name, ['longbow', 'reactive_strike'], marque);
  const spent = () =>
    gm.evaluate(
      (actor) => [game.actors.getName(actor).system.resources.foc.value, game.messages.size],
      name,
    );
  const before = await spent();
  const hud = await openHud(gm, name);
  await settled(gm);
  await actionButton(hud, 'Reactive Strike').click();
  await expect(gm.locator('#notifications')).toContainText('Nothing was spent');
  expect(await attendreRepos(gm)).toBe(true);
  await expect(consume(gm)).toHaveCount(0);
  await expect(choice(gm)).toHaveCount(0);
  expect(await spent()).toEqual(before);
});

const noFocus = (gm: Page) =>
  gm.evaluate(
    (name) =>
      game.actors.getName(name).update({
        'system.resources.foc': { value: 0, max: { useOverride: false, override: null } },
      }),
    DEMO.adversary,
  );

test('adversaire : l’attaque à 1 action avec une allonge, ni la portée seule ni 2 actions', async ({
  gm,
  marque,
}) => {
  await give(gm, DEMO.adversary, ['reactive_strike'], marque);
  await gm.evaluate(
    async ({ name, mark }) => {
      const attack = (label: string, id: string, value: number, text: string) => ({
        ...mark,
        name: label,
        type: 'action',
        system: {
          id,
          activation: { type: 'skill_test', cost: { type: 'act', value } },
          skillTest: { skill: 'ath', attribute: 'default' },
          damage: { formula: '1d6', type: 'keen' },
          description: { value: `<p>Attack +4; ${text}; Targets one</p>` },
        },
      });
      const actor = game.actors.getName(name);
      // Ce que l'adversaire de démonstration n'a pas : de la focalisation (retirée à la fin).
      await actor.update({ 'system.resources.foc.max': { useOverride: true, override: 2 } });
      await actor.update({ 'system.resources.foc.value': 2 });
      await game.settings.set('enhancedcombathud', 'targetPickerGuideShown', true);
      await actor.createEmbeddedDocuments('Item', [
        attack('Strike: Claw', 'strike-claw', 1, 'Reach 10 ft.'),
        attack('Strike: Dart', 'strike-dart', 1, 'Range 80/320 ft'),
        attack('Maul', 'maul', 2, 'Reach 5 ft.'),
      ]);
      await game.combat.nextTurn();
    },
    { name: DEMO.adversary, mark: marquer({}, marque) },
  );
  await gm.evaluate(
    (target) =>
      canvas.tokens.placeables
        .find((t: any) => t.name === target)
        .setTarget(true, { releaseOthers: true }),
    DEMO.character,
  );
  await openTokenHud(gm, DEMO.adversary);
  await settled(gm);
  const hud = gm.locator('.extended-combat-hud');
  const [claw, dart, maul] = ['Claw', 'Dart', 'Maul'].map((label) => actionButton(hud, label));
  await expect(claw!).toHaveClass(/ceh-reaction/);
  await expect(claw!).not.toHaveClass(/ceh-grayed/);
  for (const other of [dart!, maul!]) {
    await expect(other).toHaveClass(/ceh-grayed/);
    await expect(other).not.toHaveClass(/ceh-reaction/);
  }
  const tooltip = gm.locator('#tooltip .ech-tooltip');
  await claw!.hover();
  await faded(tooltip);
  await expect(tooltip).toContainText('Reactive Strike');
  await gm.mouse.move(800, 100);

  // Une seule possibilité : le bouton Reactive Strike frappe sans demander, comme le bouton de l'attaque.
  const spent = () =>
    gm.evaluate(
      ({ name, scope }) => {
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        const sum = (flag: string) =>
          Object.values<any>(combatant.getFlag(scope, flag) ?? {}).reduce(
            (total, group) => total + group.remaining,
            0,
          ) as number;
        return { actions: sum('actionsAvailableGroups'), reaction: sum('reactionsAvailable') };
      },
      { name: DEMO.adversary, scope: AE },
    );
  const before = await spent();
  await actionButton(hud, 'Reactive Strike').click();
  await consume(gm).locator('button[data-action="close"]').click();
  await expect(choice(gm)).toHaveCount(0);
  expect(await attendreRepos(gm)).toBe(true);
  expect(await spent()).toEqual(before);

  await claw!.click();
  await pay(gm);
  await submitRoll(gm);
  await expect.poll(spent).toEqual({ actions: before.actions, reaction: before.reaction - 1 });
  await expect(claw!).toHaveClass(/ceh-grayed/);
});
