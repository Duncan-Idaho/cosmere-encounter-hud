// La grille de déplacement, avec canvas : Argon ne crée sa zone de déplacement qu'avec un jeton.
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { join, leave, type Session } from './foundry';

/** MJ sans canvas (fixtures) ; le joueur, lui, voit la scène. */
const test = base.extend<{ seated: Session }>({
  seated: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // Advanced Encounters compte sur un MJ actif.
    const session = await join(browser, baseURL!, DEMO.player, { canvas: true });
    await use(session);
    await leave(session);
  },
});

const grid = (page: Page) => page.locator('.cosmere-movement');

/** « parcourues/ouvertes/potentielles » d'un mode. */
async function counts(page: Page, mode = 'walk') {
  const block = grid(page).locator(`.cosmere-mode[data-mode="${mode}"]`);
  const values = await Promise.all(
    ['traveled', 'open', 'potential'].map((kind) =>
      block.locator(`.cosmere-count-${kind}`).textContent(),
    ),
  );
  return values.join('/');
}

async function openHud(page: Page) {
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await ui.ARGON.bind(token);
  }, DEMO.character);
  await expect(grid(page)).toBeVisible();
}

const startTurn = (page: Page) =>
  page.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
  }, DEMO.character);

const useMove = (page: Page) =>
  page.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const action = actor.actions.find((a: any) => a.system.id === 'move');
    await action.use({ actor, configurable: false, shouldConsume: false });
  }, DEMO.character);

/** Déplace le jeton du personnage de `cells` cases vers le haut. */
const moveUp = (page: Page, cells: number) =>
  page.evaluate(
    async ({ name, cells }) => {
      const token = game.scenes.active.tokens.getName(name);
      await token.move({ x: token.x, y: token.y - cells * token.parent.grid.size });
    },
    { name: DEMO.character, cells },
  );

const travel = (gm: Page) =>
  gm.evaluate(
    ({ name, scope }) =>
      game.combat.combatants.find((c: any) => c.actor.name === name).getFlag(scope, 'travel') ?? [],
    { name: DEMO.character, scope: MODULE_ID },
  );

let origin: { x: number; y: number };

test.beforeEach(async ({ gm }) => {
  origin = await gm.evaluate((name) => {
    const { x, y } = game.scenes.active.tokens.getName(name);
    return { x, y };
  }, DEMO.character);
});

/** Remet le jeton, la fiche et le combat de démonstration comme au départ. */
test.afterEach(async ({ gm }) => {
  await gm.evaluate(
    async ({ name, position, scope }) => {
      await game.combat.update({ round: 1, turn: null });
      for (const combatant of game.combat.combatants) {
        await combatant.resetActivation();
        if (!combatant.isBoss && combatant.turnSpeed === 'fast') await combatant.toggleTurnSpeed();
        await combatant.onTurnStart();
        await combatant.unsetFlag(scope, 'travel');
      }
      const token = game.scenes.active.tokens.getName(name);
      await token.update({ ...position, movementAction: null }, { animate: false });
      await token.clearMovementHistory();
      await token.actor.update({
        'system.movement.fly.rate.override': 0,
        'system.movement.swim.rate.override': 0,
      });
    },
    { name: DEMO.character, position: origin, scope: MODULE_ID },
  );
});

test('déplacer le jeton : cases parcourues, budget ouvert, retour arrière, nouveau round', async ({
  gm,
  seated,
}) => {
  const player = seated.page;
  await startTurn(player);
  await openHud(player);

  // Vitesse 25 (5 cases), tour lent : trois actions.
  await expect.poll(() => counts(player)).toBe('0/0/15');
  await expect(grid(player).locator('.cosmere-mode')).toHaveCount(1);
  await expect(grid(player).locator('.cosmere-mode-column')).toHaveCount(3);
  const walk = await player.evaluate(() => game.i18n.localize('COSMERE.Actor.Movement.Type.Walk'));
  await expect(grid(player).locator('.cosmere-mode-active .cosmere-mode-label')).toHaveText(walk);

  await useMove(player);
  await expect.poll(() => counts(player)).toBe('0/5/10');

  await moveUp(player, 2);
  await expect.poll(() => counts(player)).toBe('2/3/10');
  await moveUp(player, 1);
  await expect.poll(() => counts(player)).toBe('3/2/10');
  await expect(grid(player).locator('.cosmere-cell-traveled')).toHaveCount(3);
  await expect(grid(player).locator('.cosmere-cell-open')).toHaveCount(2);

  // Le MJ annule le dernier déplacement. Advanced Encounters ne rend pas le budget.
  await gm.evaluate(async (name) => {
    const token = game.scenes.active.tokens.getName(name);
    await token.revertRecordedMovement(token.movementHistory.at(-1).movementId);
  }, DEMO.character);
  await expect.poll(() => counts(player)).toBe('2/2/10');

  // La fin du tour garde le parcours ; un nouveau round le remet à zéro.
  await player.evaluate(() => game.combat.nextTurn());
  await expect.poll(() => gm.evaluate(() => game.combat.turn)).toBeNull();
  expect(await travel(gm)).toHaveLength(1);
  await gm.evaluate(() => game.combat.nextRound());
  await expect.poll(() => travel(gm)).toHaveLength(0);
  await expect.poll(async () => (await counts(player)).split('/')[0]).toBe('0');

  expect(seated.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('d’autres modes : montrés côte à côte, lisibles à 768 px de haut', async ({ gm, seated }) => {
  const player = seated.page;
  await openHud(player);
  await gm.evaluate(
    (name) =>
      game.actors.getName(name).update({
        'system.movement.fly.rate.override': 80,
        'system.movement.swim.rate.override': 10,
      }),
    DEMO.character,
  );
  await expect(grid(player).locator('.cosmere-mode')).toHaveCount(3);
  await expect.poll(() => counts(player, 'fly')).toBe('0/0/48');

  await gm.evaluate(
    (name) => game.scenes.active.tokens.getName(name).update({ movementAction: 'fly' }),
    DEMO.character,
  );
  await expect(grid(player).locator('.cosmere-mode-active')).toHaveAttribute('data-mode', 'fly');

  // Argon ne suit pas la taille de la fenêtre : redessiner avant de mesurer.
  await player.setViewportSize({ width: 1366, height: 768 });
  await player.evaluate(() => ui.ARGON.refresh());
  await openHud(player);
  const layout = await grid(player).evaluate((zone) => {
    const box = zone.getBoundingClientRect();
    const inside = [...zone.querySelectorAll('.cosmere-mode, .cosmere-cell')].every((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return (
        left >= box.left - 1 &&
        right <= box.right + 1 &&
        top >= box.top - 1 &&
        bottom <= box.bottom + 1
      );
    });
    const cells = [...zone.querySelectorAll('.cosmere-cell')].map((cell) =>
      cell.getBoundingClientRect(),
    );
    return {
      inside,
      width: Math.min(...cells.map((cell) => cell.width)),
      height: Math.min(...cells.map((cell) => cell.height)),
    };
  });
  expect(layout.inside).toBe(true);
  // Le portrait laisse la place : la zone ne recouvre pas la barre des actions.
  const [zone, actions] = await Promise.all(
    ['.cosmere-movement', '.extended-combat-hud .action-hud'].map((selector) =>
      player.locator(selector).boundingBox(),
    ),
  );
  expect(zone!.x + zone!.width).toBeLessThanOrEqual(actions!.x + 1);
  expect(layout.width).toBeGreaterThanOrEqual(7);
  expect(layout.height).toBeGreaterThanOrEqual(5);
});
