// Pourquoi un bouton est grisé (#171) : l'infobulle et le clic refusé d'un joueur, une fois par sorte de refus.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { actionButton, faded, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';
const FOCUS = 'Essai concentration';

/** Le tour du personnage, avec `remaining` actions ; `own` faux : personne n'agit. */
async function prepare(gm: Page, { own = true, remaining = 3 } = {}): Promise<void> {
  await gm.evaluate(
    async ({ name, scope, own, remaining }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      await combatant.markActivated();
      await game.combat.setCurrentTurnFromCombatant(combatant);
      if (!own) await game.combat.nextTurn();
      const groups = foundry.utils.deepClone(combatant.getFlag(scope, 'actionsAvailableGroups'));
      for (const group of groups as any[]) group.remaining = remaining;
      await combatant.setFlag(scope, 'actionsAvailableGroups', groups);
    },
    { name: DEMO.character, scope: AE, own, remaining },
  );
  expect(await attendreRepos(gm)).toBe(true);
}

const setStatus = (gm: Page, id: string, on: boolean) =>
  gm.evaluate(
    ({ name, id, on }) => game.actors.getName(name).toggleStatusEffect(id, { active: on }),
    { name: DEMO.character, id, on },
  );

const setForce = (gm: Page, value: string) =>
  gm.evaluate(([id, v]) => game.settings.set(id!, 'forceGrayed', v!), [MODULE_ID, value]);

const remaining = (gm: Page) =>
  gm.evaluate(
    ({ name, scope }) =>
      game.combat.combatants
        .find((c: any) => c.actor.name === name)
        .getFlag(scope, 'actionsAvailableGroups')[0].remaining as number,
    { name: DEMO.character, scope: AE },
  );

const hudOf = (page: Page) => page.locator('.extended-combat-hud');
const notice = (page: Page) => page.locator('#tooltip .ceh-unavailable');
const warning = (page: Page, text: string | RegExp) =>
  page.locator('#notifications .notification').filter({ hasText: text });

const clearWarnings = (page: Page) => page.evaluate(() => (ui as any).notifications.clear());

/** L'infobulle dit la raison ; le clic l'affiche en message et ne joue rien. */
async function refused(gm: Page, page: Page, name: string, reason: RegExp): Promise<void> {
  const button = actionButton(hudOf(page), name);
  await expect(button).toHaveClass(/ceh-grayed/);
  await settled(page);
  await page.mouse.move(800, 100);
  await button.hover();
  await expect(notice(page)).toHaveText(reason);
  const before = await remaining(gm);
  await clearWarnings(page);
  await button.click();
  await expect(warning(page, reason)).toHaveCount(1);
  expect(await attendreRepos(page)).toBe(true);
  expect(await remaining(gm)).toBe(before);
}

test.afterEach(async ({ gm, player }) => {
  for (const id of ['unconscious', 'restrained', 'prone']) await setStatus(gm, id, false);
  await setForce(gm, 'gm');
  await gm.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    await actor.update({ 'system.resources.foc.value': actor.system.resources.foc.max.value });
  }, DEMO.character);
  for (const page of [gm, player]) await clearWarnings(page);
});

test('actions épuisées, puis hors de son tour', async ({ gm, player }, testInfo) => {
  await prepare(gm, { remaining: 0 });
  await openTokenHud(player);
  await refused(gm, player, 'Brace', /^\s*Not enough actions left\.\s*$/);

  await prepare(gm, { own: false });
  await refused(gm, player, 'Brace', /It is not this character's turn\./);

  // La taille affichée, à deux hauteurs de fenêtre.
  for (const height of [758, 1440]) {
    await player.setViewportSize({ width: 1600, height });
    await openTokenHud(player);
    await settled(player);
    await player.mouse.move(800, 100);
    await actionButton(hudOf(player), 'Brace').hover();
    await expect(notice(player)).toBeVisible();
    await faded(player.locator('#tooltip .ech-tooltip'));
    await player.screenshot({ path: testInfo.outputPath(`raison-${height}.png`) });
  }
});

test('un état du personnage : Unconscious', async ({ gm, player }) => {
  await prepare(gm);
  await setStatus(gm, 'unconscious', true);
  await openTokenHud(player);
  await refused(gm, player, 'Brace', /Unconscious/);
});

test('ce que l’action exige : « Se relever » debout, puis Restrained', async ({ gm, player }) => {
  await prepare(gm);
  await openTokenHud(player);
  await refused(gm, player, 'Stand Up', /must be Prone/i);
  await setStatus(gm, 'prone', true);
  await setStatus(gm, 'restrained', true);
  await refused(gm, player, 'Stand Up', /Restrained/);
});

test('une frappe grisée dit pourquoi, sans ouvrir le sélecteur de cibles', async ({
  gm,
  player,
}) => {
  await prepare(gm, { remaining: 0 });
  await openTokenHud(player);
  const weapon = hudOf(player).locator('[data-uuid]').first();
  await expect(weapon).toHaveClass(/ceh-grayed/);
  await settled(player);
  await weapon.hover();
  await expect(notice(player)).toHaveText('Not enough actions left.');
  await clearWarnings(player);
  await weapon.click();
  await expect(warning(player, 'Not enough actions left.')).toHaveCount(1);
});

test('ressource manquante : le bouton reste actif, le système refuse et le dit', async ({
  gm,
  player,
  marque,
}) => {
  await gm.evaluate(
    async ({ actor, item }) => {
      const owner = game.actors.getName(actor);
      await owner.update({ 'system.resources.foc.value': 0 });
      await owner.createEmbeddedDocuments('Item', [item]);
    },
    {
      actor: DEMO.character,
      item: marquer(
        {
          name: FOCUS,
          type: 'action',
          system: {
            activation: {
              type: 'utility',
              cost: { type: 'act', value: 1 },
              consumption: [{ type: 'resource', resource: 'foc', value: { min: 1, max: 1 } }],
            },
          },
        },
        marque,
      ),
    },
  );
  await prepare(gm);
  await openTokenHud(player);
  // Peut être rangée derrière +N selon la place : le clic passe alors par le bouton lui-même.
  const button = actionButton(hudOf(player), FOCUS);
  await settled(player);
  if (!(await button.count()))
    await hudOf(player).locator('.cosmere-cost-act1 .cosmere-more').click();
  await expect(button).not.toHaveClass(/ceh-grayed/);
  const before = await remaining(gm);
  await clearWarnings(player);
  await button.click();
  await player.locator('dialog.item-consume button[data-action="continue"]').click();
  await expect(warning(player, /not enough of resource/)).toHaveCount(1);
  expect(await attendreRepos(player)).toBe(true);
  expect(await remaining(gm)).toBe(before);
});

test('le réglage « Qui peut utiliser un bouton grisé » garde son effet', async ({ gm, player }) => {
  await prepare(gm, { own: false });
  await openTokenHud(player);
  await refused(gm, player, 'Brace', /It is not this character's turn\./);

  await setForce(gm, 'all');
  await openTokenHud(player);
  await settled(player);
  await clearWarnings(player);
  const before = await remaining(gm);
  await actionButton(hudOf(player), 'Brace').click();
  await expect.poll(() => remaining(gm)).toBe(before - 1);
  await expect(warning(player, /It is not this character's turn\./)).toHaveCount(0);
});
