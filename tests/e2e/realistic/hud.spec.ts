// Le HUD sur les acteurs réalistes : il s'ouvre sans erreur, et le Radieux marche et vole.
// Les captures vont dans test-results/ (ignoré) : elles montrent du contenu sous licence.
import { expect, test as base } from '../fixtures';
import { DEMO } from '../demo';
import { join, leave, type Session } from '../foundry';
import { openHud } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';

const test = base.extend<{ seated: Session }>({
  seated: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // Advanced Encounters compte sur un MJ actif.
    const session = await join(browser, baseURL!, DEMO.player, { canvas: true });
    await use(session);
    await leave(session);
  },
});

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

/** Une image ou un son absent n'est pas une erreur du HUD. */
const real = (errors: string[]) => errors.filter((e) => !e.includes('Failed to load resource'));

test('le HUD du MJ s’ouvre sur chaque acteur', async ({ gmSession }, info) => {
  const { page, errors } = gmSession;
  const adversaries = Object.values(await findAdversaries(page)).map((a) => a.name);
  const before = real(errors).length;

  for (const name of [REALISTIC.hero, REALISTIC.radiant, ...adversaries]) {
    const hud = await openHud(page, name);
    await expect(hud.locator('.portrait-hud')).toContainText(name);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  expect(real(errors).slice(before)).toEqual([]);
});

test('le Radieux a ses grilles de marche et de vol', async ({ seated }, info) => {
  const { page } = seated;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await ui.ARGON.bind(token);
  }, REALISTIC.radiant);

  for (const mode of ['walk', 'fly']) {
    await expect(
      page.locator(`.cosmere-movement .cosmere-mode[data-mode="${mode}"]`),
    ).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('radieux.png') });
});

test('un clic sur la colonne vol choisit le mode, et le déplacement y est compté', async ({
  seated,
}) => {
  const { page } = seated;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await token.document.update({ movementAction: 'walk' });
    await ui.ARGON.bind(token);
  }, REALISTIC.radiant);

  const fly = page.locator('.cosmere-movement .cosmere-mode[data-mode="fly"]');
  await fly.click();
  await expect(fly).toHaveClass(/cosmere-mode-active/);
  expect(
    await page.evaluate(
      (name) =>
        (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name).document
          .movementAction,
      REALISTIC.radiant,
    ),
  ).toBe('fly');

  // Le tour du Radieux, une action de déplacement, puis un déplacement : il est noté en vol.
  const origin = await page.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
    const actor = game.actors.getName(name);
    const action = actor.actions.find((a: any) => a.system.id === 'move');
    await action.use({ actor, configurable: false, shouldConsume: false });
    const { x, y } = combatant.token;
    return { x, y };
  }, REALISTIC.radiant);
  try {
    await page.evaluate(async (name) => {
      const doc = game.scenes.active.tokens.getName(name);
      await doc.move({ x: doc.x + doc.parent.grid.size * 2, y: doc.y });
    }, REALISTIC.radiant);
    await expect(
      page.locator('.cosmere-movement .cosmere-mode[data-mode="fly"] .cosmere-count-traveled'),
    ).not.toHaveText('0');
    await expect(
      page.locator('.cosmere-movement .cosmere-mode[data-mode="walk"] .cosmere-count-traveled'),
    ).toHaveText('0');
  } finally {
    await page.evaluate(
      async ({ name, origin }) => {
        await game.combat.update({ round: 1, turn: null });
        for (const combatant of game.combat.combatants) {
          await combatant.resetActivation();
          await combatant.onTurnStart();
          await combatant.unsetFlag('cosmere-encounter-hud', 'travel');
        }
        const doc = game.scenes.active.tokens.getName(name);
        await doc.update({ ...origin, movementAction: null }, { animate: false });
        await doc.clearMovementHistory();
      },
      { name: REALISTIC.radiant, origin },
    );
  }
});

test('une action de surge n’ajoute aucune case de déplacement, ni en marche ni en vol', async ({
  seated,
}) => {
  const { page } = seated;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await ui.ARGON.bind(token);
  }, REALISTIC.radiant);

  const used = async (mode: string, action: string) =>
    page.evaluate(
      async ({ name, mode, action }) => {
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        await combatant.markActivated();
        await game.combat.setCurrentTurnFromCombatant(combatant);
        await combatant.token.update({ movementAction: mode });
        const actor = game.actors.getName(name);
        const item = actor.actions.find((a: any) => a.name === action);
        const clear = () =>
          combatant.setFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction', {
            walk: 0,
            swim: 0,
            fly: 0,
            blink: 0,
          });
        await clear();
        return item.parent?.type;
      },
      { name: REALISTIC.radiant, mode, action },
    );

  // Le vrai geste : clic dans le HUD, puis les dialogues du système, lus sans se presser. Ils
  // viennent après `preUseItem` : un délai compté de là expirait avant l'ajout.
  const clicked = async (mode: string, action: string) => {
    const type = await used(mode, action);
    await page
      .locator('.extended-combat-hud .action-element.item-button')
      .filter({ hasText: new RegExp(`^\\s*${action}\\s*$`, 'i') })
      .first()
      .click();
    const dialog = page
      .locator('dialog button, .application button')
      .filter({ hasText: /^\s*(Continue|Roll)\s*$/i });
    await expect(dialog.first()).toBeVisible();
    for (let step = 0; step < 3 && (await dialog.count()) > 0; step++) {
      await page.waitForTimeout(4000);
      await dialog.last().click();
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(1500);
    const after = await page.evaluate(
      (name) => ({
        ...game.combat.combatants
          .find((c: any) => c.actor.name === name)
          .getFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction'),
      }),
      REALISTIC.radiant,
    );
    return { type, after };
  };

  try {
    for (const mode of ['walk', 'fly']) {
      const { type, after } = await clicked(mode, 'Gravitation');
      expect(type).toBe('power');
      expect(after).toEqual({ walk: 0, swim: 0, fly: 0, blink: 0 });
    }
    // Une vraie action de déplacement continue d'ouvrir son budget.
    await used('walk', 'Move');
    const after = await page.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      const item = actor.actions.find((a: any) => a.name === 'Move');
      await item.use({ actor, configurable: false, shouldConsume: false });
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      return {
        ...combatant.getFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction'),
      };
    }, REALISTIC.radiant);
    expect(after.walk).toBeGreaterThan(0);
    // La colonne de vol reste là, avec son taux.
    await expect(page.locator('.cosmere-movement .cosmere-mode[data-mode="fly"]')).toBeVisible();
  } finally {
    await page.evaluate(async (name) => {
      await game.combat.update({ round: 1, turn: null });
      for (const combatant of game.combat.combatants) {
        await combatant.resetActivation();
        await combatant.onTurnStart();
      }
      await game.scenes.active.tokens.getName(name).update({ movementAction: null });
    }, REALISTIC.radiant);
  }
});
