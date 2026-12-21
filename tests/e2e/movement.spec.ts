// La colonne de gauche (actions restantes, grille de déplacement), avec canvas : Argon ne crée sa zone
// de déplacement qu'avec un jeton.
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { join, leave, waitForReady, type Session } from './foundry';
import { glyphs, openTokenHud } from './hud';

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
  await openTokenHud(player);

  // Vitesse 25 (5 cases), tour lent : trois actions.
  await expect.poll(() => counts(player)).toBe('0/0/15');
  await expect(grid(player).locator('.cosmere-mode')).toHaveCount(1);
  await expect(grid(player).locator('.cosmere-mode-column')).toHaveCount(3);
  const walk = await player.evaluate(() => game.i18n.localize('COSMERE.Actor.Movement.Type.Walk'));
  await expect(grid(player).locator('.cosmere-mode-active .cosmere-mode-label')).toHaveText(walk);

  await expect.poll(() => glyphs(player, 'action')).toBe('3/3');

  await useMove(player);
  await expect.poll(() => glyphs(player, 'action')).toBe('2/3');
  await expect.poll(() => counts(player)).toBe('0/5/10');

  await moveUp(player, 2);
  await expect.poll(() => counts(player)).toBe('2/3/10');
  await moveUp(player, 1);
  await expect.poll(() => counts(player)).toBe('3/2/10');
  await expect(grid(player).locator('.cosmere-cell-traveled')).toHaveCount(3);
  await expect(grid(player).locator('.cosmere-cell-open')).toHaveCount(2);

  // Le MJ annule le dernier déplacement : le module rend le budget qu'Advanced Encounters a consommé.
  await gm.evaluate(async (name) => {
    const token = game.scenes.active.tokens.getName(name);
    await token.revertRecordedMovement(token.movementHistory.at(-1).movementId);
  }, DEMO.character);
  await expect.poll(() => counts(player)).toBe('2/3/10');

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
  await openTokenHud(player);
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
  await openTokenHud(player);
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

/** Les écrans de l'étude de mise en page (#26). */
const SCREENS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

const setScale = (page: Page, scale: number | null) =>
  page.evaluate(async (value) => {
    await game.settings.set('enhancedcombathud', 'autoScale', value === null);
    if (value !== null) await game.settings.set('enhancedcombathud', 'scale', value);
  }, scale);

test('la colonne tient et se lit aux écrans de l’étude, un ou deux modes', async ({
  gm,
  seated,
}, info) => {
  const player = seated.page;
  await startTurn(player);
  // Un groupe supplémentaire au nom long : il ne doit pas élargir la colonne.
  await gm.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    const scope = 'cosmere-advanced-encounters';
    await combatant.setFlag(scope, 'actionsAvailableGroups', [
      ...combatant.getFlag(scope, 'actionsAvailableGroups'),
      { max: 1, remaining: 1, used: 0, name: 'Action supplémentaire' },
    ]);
  }, DEMO.character);
  await useMove(player);

  for (const fly of [0, 40]) {
    await gm.evaluate(
      ({ name, fly }) =>
        game.actors.getName(name).update({ 'system.movement.fly.rate.override': fly }),
      { name: DEMO.character, fly },
    );
    for (const screen of SCREENS) {
      // `null` : l'échelle automatique d'Argon.
      for (const scale of [null, 0.5]) {
        await player.setViewportSize(screen);
        await setScale(player, scale);
        await player.evaluate(() => ui.ARGON.refresh());
        const column = await openTokenHud(player);
        await expect(column.locator('.cosmere-mode')).toHaveCount(fly ? 2 : 1);
        await expect(column.locator('.cosmere-action-row')).toHaveCount(2);
        const e = scale ?? screen.height / 2000;
        const where = `${screen.width}×${screen.height}, échelle ${scale ?? 'auto'}, vol ${fly}`;
        // Argon anime le passage à la nouvelle échelle.
        await expect.poll(async () => (await column.boundingBox())!.height).toBeCloseTo(375 * e, 0);

        const shown = await column.evaluate((zone) => {
          const box = zone.getBoundingClientRect();
          const rect = (element: Element) => element.getBoundingClientRect();
          const parts = zone.querySelectorAll(
            '.cosmere-glyph, .cosmere-action-name, .cosmere-mode, .cosmere-cell',
          );
          const outside = [...parts]
            .filter((element) => {
              const { left, right, top, bottom } = rect(element);
              return (
                left < box.left - 1 ||
                right > box.right + 1 ||
                top < box.top - 1 ||
                bottom > box.bottom + 1
              );
            })
            .map((element) => element.className);
          const smallest = (selector: string) =>
            Math.min(...[...zone.querySelectorAll(selector)].map((el) => rect(el).height));
          const style = getComputedStyle(zone);
          // Les trois flèches du tour tiennent sur une ligne, à côté de la réaction.
          const arrows = [
            ...zone.querySelectorAll('[data-group="base"] .cosmere-glyph-action'),
          ].map((el) => Math.round(rect(el).top));
          return {
            outside,
            lines: new Set(arrows).size,
            glyph: smallest('.cosmere-glyph-action'),
            cell: smallest('.cosmere-cell'),
            background: style.backgroundColor,
            portrait: getComputedStyle(document.querySelector('.portrait-hud')!).backgroundColor,
            weights: [
              ...zone.querySelectorAll('.cosmere-mode-label, .cosmere-mode-counts div'),
            ].map((el) => getComputedStyle(el).fontWeight),
          };
        });
        expect(shown.outside, where).toEqual([]);
        expect(shown.lines, where).toBe(1);
        expect(shown.background, where).toBe(shown.portrait);
        expect(new Set(shown.weights), where).toEqual(new Set(['700']));
        // La flèche fait 26 px avant l'échelle, 36 dès deux modes.
        expect(shown.glyph, where).toBeCloseTo((fly ? 36 : 26) * e, 0);
        expect(shown.cell, where).toBeGreaterThanOrEqual(5);

        const boxes = () =>
          Promise.all(
            ['.cosmere-movement', '.extended-combat-hud .action-hud'].map((selector) =>
              player.locator(selector).boundingBox(),
            ),
          );
        // Argon anime l'échelle et recale la barre : attendre qu'elle se pose (intermittent sinon).
        await expect
          .poll(
            async () => {
              const [zone, actions] = await boxes();
              return actions!.x + 1 - (zone!.x + zone!.width) >= 0;
            },
            { message: where },
          )
          .toBe(true);
        const [zone] = await boxes();
        await player.screenshot({
          path: info.outputPath(`${screen.height}-${scale ?? 'auto'}-vol${fly}.png`),
          clip: {
            x: 0,
            y: zone!.y - 20,
            width: zone!.x + zone!.width + 200,
            height: zone!.height + 20,
          },
        });
      }
    }
  }
  await setScale(player, null);
  expect(seated.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

/** Pose (ou retire, `null`) le trajet prévu du glissement, comme le fait Foundry avant de rafraîchir la règle. */
const plan = (page: Page, costs: number[] | null) =>
  page.evaluate(
    ({ name, costs }) => {
      const token = game.scenes.active.tokens.getName(name).object;
      if (costs) {
        const waypoint = (cost: number) => ({ x: token.x, y: token.y, action: 'walk', cost });
        token._plannedMovement[game.user.id] = {
          foundPath: [waypoint(0), ...costs.map(waypoint)],
          unreachableWaypoints: [],
          history: [],
          hidden: false,
          searching: false,
        };
      } else delete token._plannedMovement[game.user.id];
      token.renderFlags.set({ refreshRuler: true });
    },
    { name: DEMO.character, costs },
  );

test('glisser le jeton : les cases du HUD se prévisualisent, sans rien écrire', async ({
  gm,
  seated,
}) => {
  const player = seated.page;
  await startTurn(player);
  await openTokenHud(player);
  await useMove(player);
  await expect.poll(() => counts(player)).toBe('0/5/10');
  const preview = grid(player).locator('.cosmere-cell-preview');

  // Trois cases : prises sur le budget ouvert.
  await plan(player, [5, 5, 5]);
  await expect(preview).toHaveCount(3);
  await expect.poll(() => counts(player)).toBe('0/5/10');

  // Huit cases : le budget est dépassé, l'action suivante est entamée.
  await plan(player, [20, 20]);
  await expect(preview).toHaveCount(8);

  // Au dépôt ou à l'annulation, la prévisualisation disparaît ; rien n'a été écrit.
  await plan(player, null);
  await expect(preview).toHaveCount(0);
  await expect.poll(() => counts(player)).toBe('0/5/10');
  expect(await travel(gm)).toHaveLength(0);

  expect(seated.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('« Unconstrained Movement » (MJ) : aucun cube marqué au glissement ; réglage inactif, il en marque', async ({
  gm,
  gmSession,
}) => {
  // Le MJ des fixtures est sans canvas : recharger avec la scène (réglage client).
  await gm.evaluate(() => {
    localStorage.setItem('ceh.keepCanvas', '1');
    localStorage.setItem('core.noCanvas', 'false');
  });
  await gm.reload();
  await waitForReady(gm);
  await gm.waitForFunction(() => canvas.ready);
  const setting = (on: boolean) =>
    gm.evaluate((value) => game.settings.set('core', 'unconstrainedMovement', value), on);
  try {
    await gm.evaluate(() => game.togglePause(false, true));
    await startTurn(gm);
    await openTokenHud(gm);
    await useMove(gm);
    await expect.poll(() => counts(gm)).toBe('0/5/10');
    const preview = grid(gm).locator('.cosmere-cell-preview');

    await setting(false);
    await plan(gm, [5, 5, 5]);
    await expect(preview).toHaveCount(3);
    await plan(gm, null);
    await expect(preview).toHaveCount(0);

    // Réglage actif : le trajet prévu ne dépense rien.
    await setting(true);
    await plan(gm, [5, 5, 5]);
    await gm.waitForTimeout(500);
    await expect(preview).toHaveCount(0);
    await plan(gm, null);

    await setting(false);
    await plan(gm, [5, 5, 5]);
    await expect(preview).toHaveCount(3);
    await plan(gm, null);
    expect(await travel(gm)).toHaveLength(0);
    expect(gmSession.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
  } finally {
    await setting(false);
    await gm.evaluate(() => localStorage.removeItem('ceh.keepCanvas'));
  }
});
