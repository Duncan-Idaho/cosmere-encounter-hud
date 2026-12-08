// Le panneau de tour et les actions restantes : en joueur sur son personnage, en MJ sur le boss. Avec
// canvas : la colonne des actions n'existe qu'avec un jeton.
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { join, leave } from './foundry';
import { glyphs, openTokenHud } from './hud';

const test = base.extend({
  gmSession: async ({ browser, baseURL }, use) => {
    const session = await join(browser, baseURL!, DEMO.gm, { canvas: true });
    await use(session);
    await leave(session);
  },
  playerSession: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // Advanced Encounters compte sur un MJ actif.
    const session = await join(browser, baseURL!, DEMO.player, { canvas: true });
    await use(session);
    await leave(session);
  },
});

const AE = 'cosmere-advanced-encounters';

function turnPanel(page: Page) {
  const panel = page.locator('.cosmere-turn-panel');
  // Les boutons masqués restent dans le DOM : on ne vise que les visibles, par leur libellé.
  const button = (label: string) =>
    panel
      .locator('.action-element:not(.hidden)')
      .filter({ has: page.getByText(label, { exact: true }) });
  return { panel, button, buttons: panel.locator('.action-element:not(.hidden)') };
}

const label = (page: Page, name: string) =>
  page.evaluate((key) => game.i18n.localize(key) as string, `${MODULE_ID}.turn.${name}`);

/** Utilise une action du personnage comme le fera le HUD : Advanced Encounters la débite. */
async function useAction(page: Page, systemId: string) {
  await page.evaluate(
    async ({ name, id }) => {
      const actor = game.actors.getName(name);
      const action = actor.actions.find((a: any) => a.system.id === id);
      await action.use({ actor, configurable: false, shouldConsume: false });
    },
    { name: DEMO.character, id: systemId },
  );
}

/** Remet le combat de démonstration comme au départ. */
async function resetCombat(gm: Page) {
  await gm.evaluate(async () => {
    await game.combat.update({ turn: null });
    for (const combatant of game.combat.combatants) {
      await combatant.resetActivation();
      if (!combatant.isBoss && combatant.turnSpeed === 'fast') await combatant.toggleTurnSpeed();
      await combatant.onTurnStart();
    }
  });
}

test.afterEach(async ({ gm }) => resetCombat(gm));

test('le joueur choisit sa vitesse, commence, dépense et finit son tour', async ({
  gm,
  playerSession,
}) => {
  const player = playerSession.page;
  await openTokenHud(player, DEMO.character);
  const { panel, button, buttons } = turnPanel(player);
  const [start, end, toFast, toSlow] = await Promise.all(
    ['start', 'end', 'toFast', 'toSlow'].map((name) => label(player, name)),
  );

  // En tour lent, le boss doit d'abord jouer son tour rapide.
  await expect(button(toFast!)).toBeVisible();
  await expect(buttons).toHaveCount(1);
  // Plus de pastilles dans le panneau : les glyphes de la colonne les remplacent.
  await expect(panel.locator('.action-pip, .cosmere-turn-pips')).toHaveCount(0);
  await expect.poll(() => glyphs(player, 'action')).toBe('3/3');
  expect(await glyphs(player, 'reaction')).toBe('1/1');

  await button(toFast!).click();
  await expect(button(toSlow!)).toBeVisible();
  await expect.poll(() => glyphs(player, 'action')).toBe('2/2');

  // Entamées avant le tour : le MJ actif les rend au début (Advanced Encounters).
  await useAction(player, 'disengage');
  await expect.poll(() => glyphs(player, 'action')).toBe('1/2');

  await button(start!).click();
  await expect(button(end!)).toBeVisible();
  await expect(buttons).toHaveCount(1);
  await expect.poll(() => glyphs(player, 'action')).toBe('2/2');
  expect(await gm.evaluate(() => game.combat.combatant?.actor.name)).toBe(DEMO.character);

  await useAction(player, 'disengage');
  await expect.poll(() => glyphs(player, 'action')).toBe('1/2');
  await useAction(player, 'dodge');
  await expect.poll(() => glyphs(player, 'reaction')).toBe('0/1');

  // Un groupe supplémentaire, posé par le MJ, paraît sous son nom.
  await gm.evaluate(
    async ({ name, scope }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      const groups = combatant.getFlag(scope, 'actionsAvailableGroups');
      await combatant.setFlag(scope, 'actionsAvailableGroups', [
        ...groups,
        { max: 1, remaining: 1, used: 0, name: 'Élan' },
      ]);
    },
    { name: DEMO.character, scope: AE },
  );
  await expect(player.locator('.cosmere-action-row[data-group="Élan"]')).toContainText('Élan');
  expect(await glyphs(player, 'action', 'Élan')).toBe('1/1');
  expect(await glyphs(player, 'action')).toBe('1/2');

  await button(end!).click();
  // Tour joué : ni commencer, ni finir, ni changer de vitesse ; le panneau vide disparaît, les glyphes
  // restent.
  await expect(buttons).toHaveCount(0);
  await expect(panel).toBeHidden();
  await expect.poll(() => gm.evaluate(() => game.combat.turn)).toBeNull();
  expect(await glyphs(player, 'action')).toBe('1/2');
  expect(await glyphs(player, 'reaction')).toBe('0/1');

  expect(playerSession.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('le boss joue en deux entrées, la rapide puis la lente', async ({ gm, playerSession }) => {
  await openTokenHud(gm, DEMO.boss);
  const { button, buttons } = turnPanel(gm);
  const [startFast, endFast, startSlow] = await Promise.all(
    ['startFast', 'endFast', 'startSlow'].map((name) => label(gm, name)),
  );

  // Pas de choix de vitesse pour un boss.
  await expect(button(startFast!)).toBeVisible();
  await expect(buttons).toHaveCount(1);
  await button(startFast!).click();
  await expect(button(endFast!)).toBeVisible();
  await expect.poll(() => glyphs(gm, 'action')).toBe('2/2');
  await button(endFast!).click();

  // L'entrée lente attend le personnage, encore à jouer en tour lent.
  await expect.poll(() => glyphs(gm, 'action')).toBe('3/3');
  await expect(buttons).toHaveCount(0);

  // Le tour rapide du boss joué, le joueur peut commencer le sien : le HUD suit sans rouvrir.
  const player = playerSession.page;
  await openTokenHud(player, DEMO.character);
  const mine = turnPanel(player);
  await mine.button(await label(player, 'start')).click();
  await mine.button(await label(player, 'end')).click();

  await expect(button(startSlow!)).toBeVisible();
});
