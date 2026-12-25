// La colonne de gauche (actions restantes, grille de déplacement).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { attendreRepos } from './kit/foundry.mjs';
import { glyphs, landed, openTokenHud, settled } from './hud';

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
const moveUp = async (page: Page, cells: number) => {
  await page.evaluate(
    async ({ name, cells }) => {
      const token = game.scenes.active.tokens.getName(name);
      await token.move({ x: token.x, y: token.y - cells * token.parent.grid.size });
    },
    { name: DEMO.character, cells },
  );
  await landed(page);
};

/** `revertRecordedMovement` du dernier déplacement. */
const revertLast = (page: Page) =>
  page.evaluate(async (name) => {
    const token = game.scenes.active.tokens.getName(name);
    await token.revertRecordedMovement(token.toObject()._movementHistory.at(-1).movementId);
  }, DEMO.character);

const travel = (gm: Page) =>
  gm.evaluate(
    ({ name, scope }) =>
      game.combat.combatants.find((c: any) => c.actor.name === name).getFlag(scope, 'travel') ?? [],
    { name: DEMO.character, scope: MODULE_ID },
  );

/** La fiche de démonstration ne vole ni ne nage. */
test.afterEach(async ({ gm }) => {
  await gm.evaluate(
    (name) =>
      game.actors.getName(name).update({
        'system.movement.fly.rate.override': 0,
        'system.movement.swim.rate.override': 0,
      }),
    DEMO.character,
  );
});

test('déplacer le jeton : cases parcourues, budget ouvert, retour arrière, nouveau round', async ({
  gm,
  player,
}) => {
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

  // Chez le MJ aussi, le jeton est arrivé.
  await landed(gm);
  // Le MJ, scène affichée, annule le dernier déplacement : contrairement au Ctrl+Z, ce retour a un coût, qu'Advanced
  // Encounters ne doit pas débiter (#129).
  await revertLast(gm);
  await expect.poll(() => counts(player)).toBe('2/3/10');

  // La fin du tour garde le parcours ; un nouveau round le remet à zéro.
  await player.evaluate(() => game.combat.nextTurn());
  await expect.poll(() => gm.evaluate(() => game.combat.turn)).toBeNull();
  expect(await travel(gm)).toHaveLength(1);
  await gm.evaluate(() => game.combat.nextRound());
  await expect.poll(() => travel(gm)).toHaveLength(0);
  await expect.poll(async () => (await counts(player)).split('/')[0]).toBe('0');
});

test('d’autres modes : montrés côte à côte, lisibles à 768 px de haut', async ({ gm, player }) => {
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

  // Argon ne suit pas la taille de la fenêtre : rouvrir le HUD avant de mesurer.
  await player.setViewportSize({ width: 1366, height: 768 });
  await openTokenHud(player);
  await settled(player);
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
  player,
}, info) => {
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
        const column = await openTokenHud(player);
        await settled(player);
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

/** Le canevas a traité les rafraîchissements demandés (un par image), et la page est au repos. */
async function ticked(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => canvas.app.ticker.addOnce(resolve));
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  expect(await attendreRepos(page)).toBe(true);
}

test('glisser le jeton : les cases du HUD se prévisualisent, sans rien écrire', async ({
  gm,
  player,
}) => {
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
});

test('« Unconstrained Movement » (MJ) : aucun cube marqué au glissement ; réglage inactif, il en marque', async ({
  gm,
}) => {
  const setting = (on: boolean) =>
    gm.evaluate((value) => game.settings.set('core', 'unconstrainedMovement', value), on);
  try {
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
    await ticked(gm);
    await expect(preview).toHaveCount(0);
    await plan(gm, null);

    await setting(false);
    await plan(gm, [5, 5, 5]);
    await expect(preview).toHaveCount(3);
    await plan(gm, null);
    expect(await travel(gm)).toHaveLength(0);
  } finally {
    await setting(false);
  }
});

const AE = 'cosmere-advanced-encounters';

const setStatus = (gm: Page, id: string, active: boolean) =>
  gm.evaluate(
    async ({ name, id, active }) => {
      await game.actors.getName(name).toggleStatusEffect(id, { active });
    },
    { name: DEMO.character, id, active },
  );

/** La vitesse réduite d'après « Se relever » : l'effet du socle porte sur le bonus. 0 : aucun. */
const setStandUpPenalty = (gm: Page, feet: number) =>
  gm.evaluate(
    async ({ name, feet }) => {
      const actor = game.actors.getName(name);
      const old = actor.effects.filter((effect: any) => effect.name === 'Stood up');
      await actor.deleteEmbeddedDocuments(
        'ActiveEffect',
        old.map((effect: any) => effect.id),
      );
      if (!feet) return;
      await actor.createEmbeddedDocuments('ActiveEffect', [
        {
          name: 'Stood up',
          changes: [{ key: 'system.movement.walk.rate.bonus', mode: 2, value: String(-feet) }],
        },
      ]);
    },
    { name: DEMO.character, feet },
  );

/** La règle `speed.net` du socle : en auto, la vitesse de la fiche est déjà réduite. */
const setSpeedNet = (gm: Page, mode: 'manual' | 'auto') =>
  gm.evaluate(
    (mode) =>
      game.settings.set('cosmere-enhanced-system', 'automation', {
        default: 'manual',
        rules: { 'speed.net': mode },
      }),
    mode,
  );

for (const speedNet of ['manual', 'auto'] as const) {
  test(`les cases suivent Slowed, Prone, Restrained et le relevé, « speed.net » ${speedNet}`, async ({
    gm,
    player,
  }) => {
    await setSpeedNet(gm, speedNet);
    await startTurn(player);
    await openTokenHud(player);
    // Vitesse 25 (5 cases), tour lent : trois actions.
    await expect.poll(() => counts(player)).toBe('0/0/15');

    try {
      // Divisée par deux, une seule fois : 13 pieds, 2 cases par action.
      for (const status of ['slowed', 'prone']) {
        await setStatus(gm, status, true);
        await expect.poll(() => counts(player)).toBe('0/0/6');
        await setStatus(gm, status, false);
        await expect.poll(() => counts(player)).toBe('0/0/15');
      }
      await setStatus(gm, 'slowed', true);
      await setStatus(gm, 'prone', true);
      await expect.poll(() => counts(player)).toBe('0/0/6');
      await setStatus(gm, 'prone', false);
      await setStatus(gm, 'slowed', false);
      await expect.poll(() => counts(player)).toBe('0/0/15');

      // Aucune case sous Restrained, la grille reste.
      await setStatus(gm, 'restrained', true);
      await expect.poll(() => counts(player)).toBe('0/0/0');
      await setStatus(gm, 'restrained', false);
      await expect.poll(() => counts(player)).toBe('0/0/15');

      // Relevé de Prone : 5 pieds de moins, 4 cases par action.
      await setStandUpPenalty(gm, 5);
      await expect.poll(() => counts(player)).toBe('0/0/12');

      // Le décompte qui suit donne le même nombre de cases.
      await useMove(player);
      await expect.poll(() => counts(player)).toBe('0/4/8');
    } finally {
      for (const status of ['slowed', 'prone', 'restrained']) await setStatus(gm, status, false);
      await setStandUpPenalty(gm, 0);
      await setSpeedNet(gm, 'manual');
    }
  });
}

test('une action réservée n’ajoute aucune case de déplacement', async ({ gm, player }) => {
  await startTurn(player);
  await openTokenHud(player);
  await expect.poll(() => counts(player)).toBe('0/0/15');

  // Comme le rappel de Flamestance ou de Windstance d'Advanced Cards : un groupe à filtre.
  await gm.evaluate(
    async ({ name, scope }) => {
      const api = game.modules.get(scope).api;
      api.registerActionFilter('cosmere-encounter-hud-tests.flurry', () => false);
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      await api.addActionGroup(combatant, {
        name: 'Flurry',
        count: 1,
        filter: 'cosmere-encounter-hud-tests.flurry',
      });
    },
    { name: DEMO.character, scope: AE },
  );

  // L'action réservée paraît sur sa ligne, sans colonne de déplacement.
  await expect.poll(() => glyphs(player, 'action', 'Flurry')).toBe('1/1');
  await settled(player);
  expect(await counts(player)).toBe('0/0/15');
});
