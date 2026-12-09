// Retour arrière (Ctrl+Z) et remise à zéro du parcours (#49), avec canevas en MJ.
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { join, leave, type Session } from './foundry';

const test = base.extend<{ gmCanvas: Session }>({
  gmCanvas: async ({ browser, baseURL }, use) => {
    const session = await join(browser, baseURL!, DEMO.gm, { canvas: true });
    await use(session);
    await leave(session);
  },
});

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

const moveUp = (page: Page) =>
  page.evaluate(async (name) => {
    const token = game.scenes.active.tokens.getName(name);
    await token.move({ x: token.x, y: token.y - token.parent.grid.size });
  }, DEMO.character);

const tokenY = (page: Page) =>
  page.evaluate((name) => game.scenes.active.tokens.getName(name).y, DEMO.character);

test.afterEach(async ({ gmCanvas }) => {
  await gmCanvas.page.evaluate(
    async ({ name, scope }) => {
      await game.combat.update({ round: 1, turn: null });
      for (const combatant of game.combat.combatants) {
        await combatant.resetActivation();
        await combatant.onTurnStart();
        await combatant.unsetFlag(scope, 'travel');
      }
      const token = game.scenes.active.tokens.getName(name);
      await token.update({ y: 500 }, { animate: false });
      await token.clearMovementHistory();
    },
    { name: DEMO.character, scope: MODULE_ID },
  );
});

/** Ctrl+lettre Z d'un clavier AZERTY : la lettre est sur la touche physique `KeyW`. */
const pressAzertyUndo = (page: Page) =>
  page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'z',
        code: 'KeyW',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );

test('Ctrl+Z (clavier AZERTY) annule aussi le déplacement et retire le parcours', async ({
  gmCanvas,
}) => {
  const page = gmCanvas.page;
  await startTurn(page);
  const before = await tokenY(page);
  await moveUp(page);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);

  await pressAzertyUndo(page);
  await expect.poll(() => tokenY(page)).toBe(before);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
  expect(gmCanvas.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('Ctrl+Z (clavier QWERTY) annule un déplacement à la fois, sans doublon', async ({
  gmCanvas,
}) => {
  const page = gmCanvas.page;
  await startTurn(page);
  const before = await tokenY(page);
  await moveUp(page);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(1);
  await moveUp(page);
  await page.keyboard.press('Control+z');
  await expect.poll(() => tokenY(page)).toBe(before - 100);
  await page.waitForTimeout(500);
  expect(await tokenY(page)).toBe(before - 100);
  await page.keyboard.press('Control+z');
  await expect.poll(() => tokenY(page)).toBe(before);
  await expect.poll(() => flag(page).then((f) => f.length)).toBe(0);
  expect(gmCanvas.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('« Unturn » d’un combattant remet son parcours à zéro, pas celui des autres', async ({
  gmCanvas,
}) => {
  const page = gmCanvas.page;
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
  expect(gmCanvas.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});
