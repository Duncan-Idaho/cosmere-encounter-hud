// Le HUD sur les acteurs réalistes : il s'ouvre sans erreur, et le Radieux marche et vole.
// Les captures vont dans test-results/ (ignoré) : elles montrent du contenu sous licence.
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { attendreRepos } from '../kit/foundry.mjs';
import { openHud, openTokenHud } from '../hud';
import { MOVEMENT_KEYS, REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

/** Une image ou un son absent n'est pas une erreur du HUD. */
const real = (errors: string[]) => errors.filter((e) => !e.includes('Failed to load resource'));

/** Le bouton d'une action dans la barre. */
const clickAction = (page: Page, action: string) =>
  page
    .locator('.extended-combat-hud .action-element.item-button')
    .filter({ hasText: new RegExp(`^\\s*${action}\\s*$`, 'i') })
    .first()
    .click();

const dialogButton = (page: Page) =>
  page
    .locator('dialog button, .application button')
    .filter({ hasText: /^\s*(Continue|Roll)\s*$/i });

/** Répond aux dialogues du système l'un après l'autre, jusqu'au repos de la page sans dialogue ouvert. */
async function answerDialogs(page: Page): Promise<void> {
  await expect(async () => {
    // Limite courte : un gestionnaire peut attendre la réponse au dialogue.
    const calm = await attendreRepos(page, { limite: 500 });
    const button = dialogButton(page).last();
    if (await button.count()) {
      const element = await button.elementHandle();
      await button.click();
      // Il se ferme en s'animant : ne pas y répondre deux fois.
      await page.waitForFunction((e) => !e?.isConnected, element);
      throw new Error('un dialogue peut en ouvrir un autre');
    }
    expect(calm).toBe(true);
  }).toPass({ intervals: [0], timeout: 30_000 });
}

test('le HUD du MJ s’ouvre sur chaque acteur', async ({ mj }, info) => {
  const { page, erreurs: errors } = mj;
  const adversaries = Object.values(await findAdversaries(page)).map((a) => a.name);
  const before = real(errors).length;

  for (const name of [REALISTIC.hero, REALISTIC.radiant, ...adversaries]) {
    const hud = await openHud(page, name);
    await expect(hud.locator('.portrait-hud')).toContainText(name);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  expect(real(errors).slice(before)).toEqual([]);
});

test('le Radieux a ses grilles de marche et de vol', async ({ player: page }, info) => {
  await openTokenHud(page, REALISTIC.radiant);

  for (const mode of ['walk', 'fly']) {
    await expect(
      page.locator(`.cosmere-movement .cosmere-mode[data-mode="${mode}"]`),
    ).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('radieux.png') });
});

test('un clic sur la colonne vol choisit le mode, et le déplacement y est compté', async ({
  player: page,
}) => {
  await page.evaluate(
    (name) => game.scenes.active.tokens.getName(name).update({ movementAction: 'walk' }),
    REALISTIC.radiant,
  );
  await openTokenHud(page, REALISTIC.radiant);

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
  await page.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
    const actor = game.actors.getName(name);
    const action = actor.actions.find((a: any) => a.system.id === 'move');
    await action.use({ actor, configurable: false, shouldConsume: false });
  }, REALISTIC.radiant);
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
});

test('une action de surge n’ajoute aucune case de déplacement, ni en marche ni en vol', async ({
  player: page,
}) => {
  await openTokenHud(page, REALISTIC.radiant);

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

  // Le vrai geste : clic dans le HUD, puis les dialogues du système.
  const clicked = async (mode: string, action: string) => {
    const type = await used(mode, action);
    await clickAction(page, action);
    await expect(dialogButton(page).first()).toBeVisible();
    await answerDialogs(page);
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
    // Advanced Encounters ouvre le budget sans que `use` l'attende.
    await (globalThis as any)[Symbol.for('banc.repos')].attendre();
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    return {
      ...combatant.getFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction'),
    };
  }, REALISTIC.radiant);
  expect(after.walk).toBeGreaterThan(0);
  // La colonne de vol reste là, avec son taux.
  await expect(page.locator('.cosmere-movement .cosmere-mode[data-mode="fly"]')).toBeVisible();
});

test('avec le fork d’Advanced Encounters, un pouvoir de sa liste garde son déplacement, en marche même en vol', async ({
  player: page,
}) => {
  const fork = await page.evaluate(
    () =>
      typeof (game.modules.get('cosmere-advanced-encounters') as any)?.api?.registerMovement ===
      'function',
  );
  test.skip(!fork, 'Advanced Encounters amont (E2E_ENCOUNTERS=upstream) : propre au fork (#91)');

  // Le nom de l'action, retrouvé par son empreinte : il n'est pas écrit ici.
  const action = await page.evaluate(
    async ({ name, key }) => {
      const movementKey = async (systemId: string) => {
        const data = new TextEncoder().encode(`cosmere-advanced-encounters/movement:${systemId}`);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
        return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
      };
      for (const item of game.actors.getName(name).actions) {
        if ((await movementKey(item.system.id)) === key) return item.name as string;
      }
      throw new Error('action de la liste absente du Radieux');
    },
    { name: REALISTIC.radiant, key: MOVEMENT_KEYS.listedPower },
  );

  await openTokenHud(page, REALISTIC.radiant);

  const budget = () =>
    page.evaluate(
      (name) => ({
        ...game.combat.combatants
          .find((c: any) => c.actor.name === name)
          .getFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction'),
      }),
      REALISTIC.radiant,
    );

  for (const mode of ['walk', 'fly']) {
    const rate = await page.evaluate(
      async ({ name, mode }) => {
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        await game.combat.update({ round: 1, turn: null });
        await combatant.resetActivation();
        await combatant.onTurnStart();
        await combatant.markActivated();
        await game.combat.setCurrentTurnFromCombatant(combatant);
        await combatant.token.update({ movementAction: mode });
        await combatant.setFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction', {
          walk: 0,
          swim: 0,
          fly: 0,
          blink: 0,
        });
        // Un déplacement au sol : la vitesse de marche, même en vol (fork #18).
        return game.actors.getName(name).system.movement.walk.rate.value as number;
      },
      { name: REALISTIC.radiant, mode },
    );

    await clickAction(page, action);
    await answerDialogs(page);

    const after = await budget();
    expect(after.walk).toBe(rate);
    expect(after.fly).toBe(0);
    await expect(
      page.locator('.cosmere-movement .cosmere-mode[data-mode="walk"] .cosmere-count-open'),
    ).not.toHaveText('0');
  }
});
