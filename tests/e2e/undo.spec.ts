// Retour arrière (Ctrl+Z) et remise à zéro du parcours (#49).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID, TEST_MODULE_ID } from './demo';
import { landed } from './hud';
import { attendreRepos } from './kit/foundry.mjs';

const flag = (page: Page) =>
  page.evaluate(
    ({ name, scope }) =>
      game.combat.combatants.find((c: any) => c.actor.name === name).getFlag(scope, 'travel') ?? [],
    { name: DEMO.character, scope: MODULE_ID },
  );

const startTurn = (page: Page) =>
  page.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
  }, DEMO.character);

const moveUp = async (page: Page) => {
  await page.evaluate(async (name) => {
    const token = game.scenes.active.tokens.getName(name);
    await token.move({ x: token.x, y: token.y - token.parent.grid.size });
  }, DEMO.character);
  await landed(page);
};

const tokenY = (page: Page) =>
  page.evaluate((name) => game.scenes.active.tokens.getName(name).y, DEMO.character);

/**
 * Le module tient pour une même action une ouverture de budget et le déplacement qui la suit de moins de 1,5 s
 * (`OPENING_WINDOW`, mesuré par `Date.now()`) : on les sépare en avançant l'horloge de la page.
 */
async function letOpeningExpire(page: Page): Promise<void> {
  expect(await attendreRepos(page)).toBe(true);
  await page.evaluate((id) => game.modules.get(id).api.avancerHorloge(2_000), TEST_MODULE_ID);
}

test('Ctrl+Z (touche physique KeyZ, QWERTY) annule le déplacement et le parcours', async ({
  gm: page,
}) => {
  await startTurn(page);
  const before = await tokenY(page);
  await moveUp(page);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);
  await moveUp(page);
  await page.keyboard.press('Control+z');
  await expect.poll(() => tokenY(page)).toBe(before - 100);
  // Une seule annulation : rien d'autre ne suit.
  expect(await attendreRepos(page)).toBe(true);
  expect(await tokenY(page)).toBe(before - 100);
  await page.keyboard.press('Control+z');
  await expect.poll(() => tokenY(page)).toBe(before);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
});

test('« Unturn » d’un combattant remet son parcours à zéro, pas celui des autres', async ({
  gm: page,
}) => {
  await startTurn(page);
  await moveUp(page);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);

  // Le tour du personnage s'arrête sans lui, un autre commence : le parcours reste affiché.
  await page.evaluate(() => game.combat.nextTurn());
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);

  await page.evaluate(async (name) => {
    await game.combat.combatants.find((c: any) => c.actor.name === name).resetActivation();
  }, DEMO.character);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
});

const ae = (page: Page) =>
  page.evaluate((name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    const flags = combatant.flags['cosmere-advanced-encounters'];
    return {
      budget: flags.remainingMovementFromLastAction,
      used: flags.actionsUsed.length,
      left: flags.actionsAvailableGroups[0].remaining,
    };
  }, DEMO.character);

const moveCells = async (page: Page, cells: number) => {
  await page.evaluate(
    async ({ name, cells }) => {
      const token = game.scenes.active.tokens.getName(name);
      await token.move({ x: token.x, y: token.y - cells * token.parent.grid.size });
    },
    { name: DEMO.character, cells },
  );
  await landed(page);
};

const useMove = (page: Page) =>
  page.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const action = actor.actions.find((a: any) => a.system.id === 'move');
    await action.use({ actor, configurable: false, shouldConsume: false });
  }, DEMO.character);

test('annuler un déplacement rend son budget, un par un', async ({ gm: page }) => {
  await startTurn(page);
  await useMove(page);
  await expect.poll(() => ae(page)).toMatchObject({ used: 1, left: 2 });
  await letOpeningExpire(page);
  expect((await ae(page)).budget.walk).toBe(25);

  await moveCells(page, 2);
  await expect.poll(() => ae(page).then((a) => a.budget.walk)).toBe(15);
  await moveCells(page, 1);
  await expect.poll(() => ae(page).then((a) => a.budget.walk)).toBe(10);

  await page.keyboard.press('Control+z');
  await expect.poll(() => ae(page).then((a) => a.budget.walk)).toBe(15);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);
  await page.keyboard.press('Control+z');
  await expect.poll(() => ae(page).then((a) => a.budget.walk)).toBe(25);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
  expect(await ae(page)).toMatchObject({ used: 1, left: 2 });
});

test('annuler le déplacement qui avait ouvert une action remet l’action et le budget d’avant', async ({
  gm: page,
}) => {
  await startTurn(page);
  expect(await ae(page)).toMatchObject({ used: 0, left: 3 });

  // Comme Advanced Encounters sans budget : l'action « Se déplacer » ouvre du budget, le jeton bouge
  // aussitôt après (son budget écrit, sinon le déplacement ne le dépense pas).
  await useMove(page);
  await expect.poll(() => ae(page).then((a) => a.budget?.walk)).toBe(25);
  await moveCells(page, 2);
  await expect.poll(() => ae(page)).toMatchObject({ used: 1, left: 2 });
  await expect.poll(() => ae(page).then((a) => a.budget.walk)).toBe(15);

  await page.keyboard.press('Control+z');
  await expect.poll(() => ae(page)).toMatchObject({ used: 0, left: 3 });
  expect((await ae(page)).budget.walk).toBe(0);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
});

test('en joueur : l’annulation rend aussi le budget', async ({ gm, player }) => {
  // Foundry refuse l'annulation à un joueur quand la partie est en pause.
  await gm.evaluate(() => game.togglePause(false, true));
  await startTurn(gm);
  await useMove(player);
  await expect.poll(() => ae(player)).toMatchObject({ used: 1, left: 2 });
  await letOpeningExpire(player);

  await moveCells(player, 3);
  await expect.poll(() => ae(player).then((a) => a.budget.walk)).toBe(10);
  await player.keyboard.press('Control+z');
  await expect.poll(() => ae(player).then((a) => a.budget.walk)).toBe(25);
  await expect.poll(() => flag(gm).then((f) => f.length)).toBe(0);
});

test('en vol : le coût est rendu dans le mode du déplacement', async ({ gm: page }) => {
  await page.evaluate(
    (name) => game.actors.getName(name).update({ 'system.movement.fly.rate.override': 80 }),
    DEMO.character,
  );
  await startTurn(page);
  await page.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.update({
      'flags.cosmere-advanced-encounters.remainingMovementFromLastAction': { fly: 40 },
    });
    await game.scenes.active.tokens.getName(name).update({ movementAction: 'fly' });
  }, DEMO.character);
  await letOpeningExpire(page);

  await moveCells(page, 2);
  await expect.poll(() => ae(page).then((a) => a.budget.fly)).toBeLessThan(40);
  await page.keyboard.press('Control+z');
  await expect.poll(() => ae(page).then((a) => a.budget.fly)).toBe(40);
  expect((await ae(page)).budget.walk).toBe(0);
  await page.evaluate(
    (name) => game.actors.getName(name).update({ 'system.movement.fly.rate.override': 0 }),
    DEMO.character,
  );
});
