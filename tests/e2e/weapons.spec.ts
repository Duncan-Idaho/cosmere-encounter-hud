import { expect, test } from './fixtures';
import { DEMO } from './demo';
import type { Session } from './foundry';

const ARGON = 'enhancedcombathud';

/** `loaded` : frappe avec l'arme à munitions, sinon avec une arme sans. */
async function strikes({ page, errors }: Session, loaded = false): Promise<void> {
  // Le combattant du personnage prend son tour : Advanced Encounters lui rend ses actions.
  const before = await page.evaluate(
    async ({ name, loaded }) => {
      const actor = game.actors.getName(name);
      const combatant = game.combat.combatants.find((c: any) => c.actor === actor);
      const flags = foundry.utils.deepClone(combatant.flags);
      await combatant.markActivated();
      await game.combat.setCurrentTurnFromCombatant(combatant);
      await ui.ARGON.bind(actor);
      const weapon = actor.items.find(
        (i: any) =>
          i.type === 'weapon' && i.system.equipped && i.system.resources?.ammo?.max > 0 === loaded,
      );
      return {
        combatant: combatant.id as string,
        flags,
        strike: weapon.strikeAction.uuid as string,
        messages: game.messages.map((m: any) => m.id as string),
        ammo: weapon.system.resources?.ammo?.value as number | undefined,
        weapon: weapon.id as string,
      };
    },
    { name: DEMO.character, loaded },
  );

  const remaining = () =>
    page.evaluate((id) => {
      const combatant = game.combat.combatants.get(id);
      const groups = combatant.getFlag('cosmere-advanced-encounters', 'actionsAvailableGroups');
      return Object.values<any>(groups ?? {}).reduce((sum, group) => sum + group.remaining, 0);
    }, before.combatant);

  try {
    await expect.poll(remaining).toBeGreaterThan(0);
    const actions = await remaining();

    await page.locator(`.extended-combat-hud [data-uuid="${before.strike}"]`).click();
    // Dialogues du système : munitions à consommer pour une arme à recharger, puis le jet.
    if (loaded) await page.locator('dialog.item-consume button[data-action="continue"]').click();
    await page.locator('dialog.roll-configuration button[data-action="submit"]').click();
    const rolled = () =>
      page.evaluate(
        (known) =>
          game.messages
            .filter((m: any) => !known.includes(m.id))
            .flatMap((m: any) => m.rolls.map((r: any) => r.constructor.name as string)),
        before.messages,
      );
    await expect.poll(rolled).toContain('D20Roll');

    expect(await rolled()).toContain('DamageRoll');
    await expect.poll(remaining).toBe(actions - 1);
    if (loaded) {
      // Munition consommée, et le compteur du bouton suit.
      const left = String(before.ammo! - 1);
      const button = page.locator(`.extended-combat-hud [data-uuid="${before.strike}"]`);
      await expect(button.locator('.quantity-1')).toHaveText(left);
    }
    expect(errors.filter((error) => error.includes('cosmere-encounter-hud'))).toEqual([]);
  } finally {
    await page.evaluate(
      async ({ combatant: id, flags, messages, weapon, ammo, name }) => {
        if (ammo !== undefined) {
          await game.actors
            .getName(name)
            .items.get(weapon)
            .update({ 'system.resources.ammo.value': ammo });
        }
        const added = game.messages.filter((m: any) => !messages.includes(m.id));
        for (const message of added) if (message.isOwner) await message.delete();
        await game.combat.nextTurn();
        const combatant = game.combat.combatants.get(id);
        await combatant.update({ flags }, { diff: false, recursive: false });
      },
      { ...before, name: DEMO.character },
    );
  }
}

test('une frappe lance le jet et débite une action (MJ)', async ({ gmSession }) => {
  await strikes(gmSession);
});

test('une frappe lance le jet et débite une action (joueur)', async ({ playerSession }) => {
  await strikes(playerSession);
});

test('une frappe à munitions en consomme une (joueur)', async ({ playerSession }) => {
  await strikes(playerSession, true);
});

test('choisir un jeu d’armes change l’équipement de la fiche', async ({ player }) => {
  const world = await player.evaluate(
    async ({ name, argon }) => {
      const actor = game.actors.getName(name);
      const weapons = actor.items.filter((i: any) => i.type === 'weapon');
      const snapshot = weapons.map((w: any) => ({
        _id: w.id,
        'system.equipped': w._source.system.equipped,
        'system.equip.hand': w._source.system.equip?.hand ?? null,
      }));
      const [first, second] = weapons;
      await actor.setFlag(argon, 'weaponSets', { 3: { primary: second.uuid, secondary: null } });
      await ui.ARGON.bind(actor);
      return { snapshot, chosen: second.name as string, other: first.name as string };
    },
    { name: DEMO.character, argon: ARGON },
  );

  const equipped = () =>
    player.evaluate(
      (name) =>
        game.actors
          .getName(name)
          .items.filter((i: any) => i.type === 'weapon' && i.system.equipped)
          .map((i: any) => i.name as string),
      DEMO.character,
    );

  try {
    await player.locator('.extended-combat-hud .set-primary[data-set="3"]').click();
    await expect.poll(equipped).toEqual([world.chosen]);
    await expect(player.locator('.extended-combat-hud .weapon-set[data-set="3"]')).toHaveClass(
      /active/,
    );

    // La fiche montre le changement.
    await player.evaluate(
      (name) => game.actors.getName(name).sheet.render({ force: true }),
      DEMO.character,
    );
    const sheet = player.locator('.application.sheet.actor');
    await sheet.locator('[data-tab="equipment"]').first().click();
    await expect(sheet.locator('.hold-1h.equipped, .hold-2h.equipped')).toHaveCount(1);
  } finally {
    await player.evaluate(
      async ({ name, argon, snapshot }) => {
        const actor = game.actors.getName(name);
        await actor.sheet.close();
        await actor.updateEmbeddedDocuments('Item', snapshot);
        await actor.unsetFlag(argon, 'weaponSets');
        await actor.unsetFlag(argon, 'activeWeaponSet');
      },
      { name: DEMO.character, argon: ARGON, snapshot: world.snapshot },
    );
  }
});
