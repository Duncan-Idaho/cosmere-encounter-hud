// Actions qu'un état interdit, et « Se relever » : en MJ et en joueur, sur le personnage dont c'est le tour.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { actionButton, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';
/** L'action qu'Advanced Encounters laisse à un personnage Unconscious, et une que la barre ne montre pas toujours. */
const ALLOWED = 'Essai permise';

const setUsability = (gm: Page, value: string) =>
  gm.evaluate(([id, v]) => game.settings.set(id!, 'checkActionUsability', v!), [AE, value]);
const setForce = (gm: Page, value: string) =>
  gm.evaluate(([id, v]) => game.settings.set(id!, 'forceGrayed', v!), [MODULE_ID, value]);
const setStatus = (gm: Page, id: string, on: boolean) =>
  gm.evaluate(
    async ({ name, id, on }) => {
      await game.actors.getName(name).toggleStatusEffect(id, { active: on });
    },
    { name: DEMO.character, id, on },
  );

async function startTurn(gm: Page): Promise<void> {
  await gm.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
  }, DEMO.character);
  expect(await attendreRepos(gm)).toBe(true);
}

async function addAllowed(gm: Page, marque: string): Promise<void> {
  await gm.evaluate(
    async ({ name, actor, mark }) => {
      await game.actors.getName(actor).createEmbeddedDocuments('Item', [
        {
          name,
          type: 'action',
          system: {
            id: 'breathe-stormlight',
            activation: { type: 'utility', cost: { type: 'act', value: 1 } },
          },
          ...mark,
        },
      ]);
    },
    { name: ALLOWED, actor: DEMO.character, mark: marquer({}, marque) },
  );
}

/** Les noms des boutons d'action et de frappe, tiroirs +N compris, selon leur aspect. */
const buttonNames = (page: Page) =>
  page.evaluate(() => {
    const names = { grayed: [] as string[], free: [] as string[] };
    for (const button of ui.ARGON.itemButtons) {
      if (!button.applyGrayed || !button.element.isConnected) continue;
      const grayed = button.element.classList.contains('ceh-grayed');
      names[grayed ? 'grayed' : 'free'].push(button.item.name);
    }
    return names;
  });

/** Ce qu'Advanced Encounters a noté pour le personnage. */
const record = (gm: Page) =>
  gm.evaluate(
    ({ name, scope }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      return {
        prone: combatant.actor.statuses.has('prone') as boolean,
        // L'effet du socle porte sur le bonus de vitesse.
        penalty: -(combatant.actor.system.movement.walk.rate.bonus ?? 0) as number,
        free: ((combatant.getFlag(scope, 'freeActionsUsed') ?? []) as any[]).map((a) => a.name),
        actions: combatant.getFlag(scope, 'actionsAvailableGroups')[0].remaining as number,
      };
    },
    { name: DEMO.character, scope: AE },
  );

async function restore(gm: Page): Promise<void> {
  for (const id of ['unconscious', 'prone']) await setStatus(gm, id, false);
  await setForce(gm, 'gm');
  await setUsability(gm, 'warn');
  await gm.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const effects = actor.effects.filter((effect: any) => effect.name === 'Stood up');
    await actor.deleteEmbeddedDocuments(
      'ActiveEffect',
      effects.map((effect: any) => effect.id),
    );
  }, DEMO.character);
}

for (const role of ['gm', 'player'] as const) {
  for (const usability of ['warn', 'block'] as const) {
    test(`Unconscious grise les actions, « ${usability} » (${role})`, async ({
      gm,
      player,
      marque,
    }) => {
      const page = role === 'gm' ? gm : player;
      try {
        await setUsability(gm, usability);
        await addAllowed(gm, marque);
        await startTurn(gm);
        await openTokenHud(page);
        await settled(page);
        const before = await buttonNames(page);
        expect(before.free).toContain(ALLOWED);
        expect(before.free.length).toBeGreaterThan(10);

        await setStatus(gm, 'unconscious', true);
        await expect.poll(async () => (await buttonNames(page)).free).toEqual([ALLOWED]);

        await setStatus(gm, 'unconscious', false);
        await expect.poll(() => buttonNames(page)).toEqual(before);
      } finally {
        await restore(gm);
      }
    });
  }
}

test('clic sur une action grisée par Unconscious : le réglage « forcer », et « block » pour tous', async ({
  gm,
  player,
}) => {
  const remaining = async () => (await record(gm)).actions;
  const clickBrace = async (page: Page) => {
    await openTokenHud(page);
    await settled(page);
    const brace = actionButton(page.locator('.extended-combat-hud'), 'Brace');
    await expect(brace).toHaveClass(/ceh-grayed/);
    await brace.click();
    expect(await attendreRepos(page)).toBe(true);
    expect(await attendreRepos(gm)).toBe(true);
  };
  try {
    await startTurn(gm);
    await setStatus(gm, 'unconscious', true);
    const start = await remaining();

    await clickBrace(player);
    expect(await remaining()).toBe(start);

    // La fiche reste libre : la même action, lancée hors du HUD, part avec l'avertissement.
    await player.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      const brace = actor.actions.find((a: any) => a.name === 'Brace');
      await actor.useItem(brace);
    }, DEMO.character);
    await expect.poll(remaining).toBe(start - 1);

    await clickBrace(gm);
    await expect.poll(remaining).toBe(start - 2);

    await startTurn(gm);
    await setForce(gm, 'all');
    await setUsability(gm, 'block');
    const blocked = await remaining();
    await clickBrace(gm);
    await clickBrace(player);
    expect(await remaining()).toBe(blocked);
  } finally {
    await restore(gm);
  }
});

for (const role of ['gm', 'player'] as const) {
  test(`« Se relever » depuis le HUD, action du socle (${role})`, async ({ gm, player }) => {
    const page = role === 'gm' ? gm : player;
    const button = actionButton(page.locator('.extended-combat-hud'), 'Stand Up');
    const setPull = (value: boolean) =>
      gm.evaluate(([id, v]) => game.settings.set(id!, 'pullActionsFromChat', v), [
        AE,
        value,
      ] as const);
    try {
      await setPull(true);
      await startTurn(gm);
      await openTokenHud(page);
      await settled(page);
      await expect(button).toHaveClass(/ceh-grayed/);

      await setStatus(gm, 'prone', true);
      await expect(button).not.toHaveClass(/ceh-grayed/);
      await settled(page);
      await button.click();
      // Prone retiré, une seule action gratuite, 5 pieds de moins.
      await expect.poll(async () => (await record(gm)).prone).toBe(false);
      expect(await attendreRepos(gm)).toBe(true);
      const after = await record(gm);
      expect(after.penalty).toBe(5);
      expect(after.free).toEqual(['Stand Up']);
      await expect(button).toHaveClass(/ceh-grayed/);

      // La vitesse revient au début du tour suivant.
      await gm.evaluate(() => game.combat.nextTurn());
      await startTurn(gm);
      await expect.poll(async () => (await record(gm)).penalty).toBe(0);
    } finally {
      await setPull(false);
      await restore(gm);
    }
  });
}
