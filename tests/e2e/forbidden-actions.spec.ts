// Actions qu'un état interdit, et « Se relever » : en MJ et en joueur, sur le personnage dont c'est le tour.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { actionButton, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';
/** L'action qu'Advanced Encounters laisse à un personnage Unconscious, et une que la barre ne montre pas toujours. */
const ALLOWED = 'Essai permise';
/** Ce qu'Advanced Cards donne à un personnage Prone : seul son `system.id` compte. */
const CARDS_ACTION = 'Essai relever';

/** L'amont n'a ni la règle ni la commande : seul le dernier essai y tourne. */
const UPSTREAM = process.env.E2E_ENCOUNTERS === 'upstream';
const forkOnly = () => test.skip(UPSTREAM, "propre au fork d'Advanced Encounters");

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
        penalty: (combatant.getFlag(scope, 'standUpSpeedPenalty') ?? 0) as number,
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
}

for (const role of ['gm', 'player'] as const) {
  for (const usability of ['warn', 'block'] as const) {
    test(`Unconscious grise les actions, « ${usability} » (${role})`, async ({
      gm,
      player,
      marque,
    }) => {
      forkOnly();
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
  forkOnly();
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
  test(`« Se relever » depuis le HUD, comme par l'icône du suivi (${role})`, async ({
    gm,
    player,
  }) => {
    forkOnly();
    const page = role === 'gm' ? gm : player;
    const button = page
      .locator('.cosmere-cost-free .action-element')
      .filter({ hasText: 'Stand up' });
    try {
      await startTurn(gm);
      await openTokenHud(page);
      await settled(page);
      await expect(button).toBeHidden();

      // L'icône du suivi : la référence.
      await setStatus(gm, 'prone', true);
      await gm.evaluate(() => ui.sidebar.changeTab('combat', 'primary'));
      await gm.evaluate(() => ui.sidebar.toggleExpanded(true));
      await gm.locator('#combat [data-action="standUp"]').first().click();
      await expect.poll(async () => (await record(gm)).free.length).toBe(1);
      const reference = await record(gm);
      expect(reference).toMatchObject({ prone: false, penalty: 5 });
      await expect(button).toBeHidden();

      // Un nouveau tour rend la vitesse et les actions.
      await gm.evaluate(() => game.combat.nextTurn());
      await startTurn(gm);
      await expect.poll(async () => (await record(gm)).penalty).toBe(0);

      await setStatus(gm, 'prone', true);
      await expect(button).toBeVisible();
      await settled(page);
      await button.click();
      await expect.poll(() => record(gm)).toEqual(reference);
      await expect(button).toBeHidden();
    } finally {
      await restore(gm);
    }
  });
}

test("« Se relever » : un seul bouton avec l'action d'Advanced Cards, HUD ouvert", async ({
  gm,
  player,
  marque,
}) => {
  forkOnly();
  const free = player.locator('.cosmere-cost-free .action-element');
  const own = free.filter({ hasText: 'Stand up' });
  const card = free.filter({ hasText: CARDS_ACTION });
  try {
    await openTokenHud(player);
    await setStatus(gm, 'prone', true);
    await expect(own).toBeVisible();

    await gm.evaluate(
      async ({ name, actor, mark }) => {
        await game.actors.getName(actor).createEmbeddedDocuments('Item', [
          {
            name,
            type: 'action',
            system: {
              id: 'cac-stand-up',
              activation: { type: 'utility', cost: { type: 'fre', value: null } },
            },
            ...mark,
          },
        ]);
      },
      { name: CARDS_ACTION, actor: DEMO.character, mark: marquer({}, marque) },
    );
    await expect(card).toBeVisible();
    await expect(own).toBeHidden();

    await gm.evaluate(
      async ({ name, actor }) => {
        await game.actors.getName(actor).items.getName(name).delete();
      },
      { name: CARDS_ACTION, actor: DEMO.character },
    );
    await expect(card).toHaveCount(0);
    await expect(own).toBeVisible();
  } finally {
    await restore(gm);
  }
});

test("Advanced Encounters d'amont : ni actions grisées par un état, ni « Se relever »", async ({
  gm,
}) => {
  test.skip(!UPSTREAM, "propre à l'amont (E2E_ENCOUNTERS=upstream)");
  try {
    await startTurn(gm);
    await openTokenHud(gm);
    await settled(gm);
    const before = await buttonNames(gm);
    for (const id of ['prone', 'unconscious']) {
      await setStatus(gm, id, true);
      expect(await attendreRepos(gm)).toBe(true);
      await settled(gm);
      expect(await buttonNames(gm)).toEqual(before);
      await expect(gm.locator('.cosmere-cost-free', { hasText: 'Stand up' })).toHaveCount(0);
    }
  } finally {
    await restore(gm);
  }
});
