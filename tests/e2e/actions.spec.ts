import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { actionButton, actionIds, actionNames, openHud, packButton, panel } from './hud';

const AE = 'cosmere-advanced-encounters';

test('les actions sont rangées par coût, les panneaux vides masqués', async ({ gm }) => {
  const hud = await openHud(gm);

  await expect(panel(hud, '1 action')).toBeVisible();
  await expect(panel(hud, '2 actions')).toBeVisible();
  await expect(panel(hud, '3 actions')).toHaveCount(0);
  await expect(panel(hud, 'Macro')).toBeVisible();

  // Des boutons directs, sans tiroir à ouvrir.
  const names = await actionNames(hud, '1 action');
  expect(names).toContain('Brace');
  expect(names).toContain('Move');
  expect(names).not.toContain('Dodge');

  // L'infobulle s'en va avec la souris.
  await actionButton(hud, 'Brace').hover();
  await expect(gm.locator('.ech-tooltip')).toContainText('Brace');
  await gm.mouse.move(800, 100);
  await expect(gm.locator('.ech-tooltip')).toBeHidden();
});

test('une action à 1 coût débite une action d’Advanced Encounters (joueur)', async ({
  gm,
  playerSession,
}) => {
  const { page: player, errors } = playerSession;
  const before = await gm.evaluate(
    ({ name, scope }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      return foundry.utils.deepClone(combatant.flags[scope] ?? {});
    },
    { name: DEMO.character, scope: AE },
  );
  const remaining = () =>
    gm.evaluate(
      ({ name, scope }) => {
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        return combatant.getFlag(scope, 'actionsAvailableGroups')?.[0]?.remaining as number;
      },
      { name: DEMO.character, scope: AE },
    );

  try {
    await player.evaluate(async (name) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      await combatant.markActivated();
      await game.combat.setCurrentTurnFromCombatant(combatant);
    }, DEMO.character);
    // Le MJ remet les actions à neuf au début du tour.
    await expect.poll(remaining).toBeGreaterThan(0);
    const start = await remaining();

    const hud = await openHud(player);
    const brace = actionButton(hud, 'Brace');
    await brace.hover();
    await expect(player.locator('.ech-tooltip')).toContainText('Brace');
    await brace.click();

    await expect.poll(remaining).toBe(start - 1);
    // L'infobulle ne reste pas après le clic.
    await expect(player.locator('.ech-tooltip')).toHaveCount(0);
    expect(errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
  } finally {
    await gm.evaluate(
      async ({ name, scope, flags }) => {
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        await game.combat.update({ turn: null });
        await combatant.resetActivation();
        await combatant.update({ [`flags.${scope}`]: flags });
      },
      { name: DEMO.character, scope: AE, flags: before },
    );
  }
});

test('le pack d’actions s’ajoute en MJ sur un adversaire', async ({ gm }) => {
  const existing = await gm.evaluate(
    (name) => game.actors.getName(name).items.map((i: any) => i.id as string),
    DEMO.adversary,
  );
  try {
    const hud = await openHud(gm, DEMO.adversary);
    await packButton(hud).click();
    await gm.locator('dialog button[data-action="common-actions-pack"]').click();

    await expect.poll(() => actionIds(gm, DEMO.adversary)).toContain('dodge');
    await expect.poll(() => actionIds(gm, DEMO.adversary)).not.toContain('common-actions-pack');
    // La barre suit sans rouvrir le HUD ; le pack là, son bouton s'en va.
    await expect(panel(hud, 'Reaction')).toBeVisible();
    await expect(packButton(hud)).toHaveCount(0);
  } finally {
    await gm.evaluate(
      async ({ name, keep }) => {
        const actor = game.actors.getName(name);
        const added = actor.items.filter((i: any) => !keep.includes(i.id)).map((i: any) => i.id);
        await actor.deleteEmbeddedDocuments('Item', added);
      },
      { name: DEMO.adversary, keep: existing },
    );
  }
});

test('le pack d’actions s’ajoute en joueur sur son personnage, si le réglage l’autorise', async ({
  gm,
  player,
}) => {
  const ids = await actionIds(gm, DEMO.character);
  expect(ids).toContain('dodge');
  await gm.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    await actor.actions.find((a: any) => a.system.id === 'dodge').delete();
  }, DEMO.character);
  try {
    const hud = await openHud(player);
    await gm.evaluate((id) => game.settings.set(id, 'playersCanGrantPacks', false), MODULE_ID);
    await expect(packButton(hud)).toHaveCount(0);
    await gm.evaluate((id) => game.settings.set(id, 'playersCanGrantPacks', true), MODULE_ID);

    await packButton(hud).click();
    await player.locator('dialog button[data-action="basic-actions-pack"]').click();

    // L'action retirée revient, sans doublon des autres.
    await expect.poll(() => actionIds(player, DEMO.character)).toEqual(ids);
  } finally {
    await gm.evaluate(
      async ({ id, name }) => {
        await game.settings.set(id, 'playersCanGrantPacks', true);
        const actor = game.actors.getName(name);
        if (!actor.actions.some((a: any) => a.system.id === 'dodge')) {
          const pack = await game.packs.get('cosmere-rpg.actions').getDocuments();
          const dodge = pack.find((i: any) => i.system.id === 'dodge');
          await actor.createEmbeddedDocuments('Item', [dodge.toObject()]);
        }
      },
      { id: MODULE_ID, name: DEMO.character },
    );
  }
});

test('la barre suit une action contenue dans un objet', async ({ gm }) => {
  const hud = await openHud(gm);
  await expect(panel(hud, 'Special')).toHaveCount(0);
  const uuid = await gm.evaluate(async (name) => {
    const weapon = game.actors.getName(name).items.find((i: any) => i.type === 'weapon');
    const action = await Item.create(
      {
        name: 'Action contenue',
        type: 'action',
        system: { activation: { type: 'utility', cost: { type: 'spe' } } },
      },
      { parent: weapon },
    );
    return action.uuid as string;
  }, DEMO.character);
  try {
    await expect(panel(hud, 'Special')).toBeVisible();

    await gm.evaluate(async (id) => {
      const action = await fromUuid(id);
      await action.update({ 'system.activation.cost': { type: 'act', value: 3 } });
    }, uuid);
    await expect(panel(hud, '3 actions')).toBeVisible();
    await expect(panel(hud, 'Special')).toHaveCount(0);
  } finally {
    await gm.evaluate(async (id) => (await fromUuid(id))?.delete(), uuid);
  }
  await expect(panel(hud, '3 actions')).toHaveCount(0);
});

// La disposition que laisse la migration d'un monde 2.x : une action rangée dans chaque objet à
// activation.
test('les actions rangées dans les objets d’un adversaire sont dans la barre', async ({ gm }) => {
  const ids = await gm.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const items = await actor.createEmbeddedDocuments(
      'Item',
      ['trait', 'talent', 'equipment', 'armor'].map((type) => ({ name: `Porteur ${type}`, type })),
    );
    for (const item of items) {
      await Item.create(
        {
          name: `Rangée ${item.type}`,
          type: 'action',
          system: { activation: { type: 'utility', cost: { type: 'spe' } } },
        },
        { parent: item },
      );
    }
    return items.map((item: any) => item.id as string);
  }, DEMO.adversary);
  try {
    const hud = await openHud(gm, DEMO.adversary);
    const names = await actionNames(hud, 'Special');
    for (const type of ['trait', 'talent', 'equipment']) {
      expect(names).toContain(`Rangée ${type}`);
    }
    // Une armure se porte : non équipée, son action n'est pas utilisable.
    expect(names).not.toContain('Rangée armor');
    await gm.evaluate(async (name) => {
      const armor = game.actors.getName(name).items.getName('Porteur armor');
      await armor.update({ 'system.equipped': true });
    }, DEMO.adversary);
    await expect.poll(() => actionNames(hud, 'Special')).toContain('Rangée armor');
  } finally {
    await gm.evaluate(
      async ({ name, ids }) => game.actors.getName(name).deleteEmbeddedDocuments('Item', ids),
      { name: DEMO.adversary, ids },
    );
  }
});
