// Le HUD sur les acteurs réalistes : il s'ouvre sans erreur, et le Radieux marche et vole.
// Les captures vont dans test-results/ (ignoré) : elles montrent du contenu sous licence.
import { expect, test as base } from '../fixtures';
import { DEMO } from '../demo';
import { join, leave, type Session } from '../foundry';
import { openHud } from '../hud';
import { MOVEMENT_KEYS, REALISTIC, UNIVERSE } from './demo';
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
        // Relu par identifiant : Advanced Encounters peut recréer des combattants pendant la boucle.
        for (const id of [...game.combat.combatants.keys()]) {
          const combatant = game.combat.combatants.get(id);
          if (!combatant?.parent) continue;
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
      // Relu par identifiant : Advanced Encounters peut recréer des combattants pendant la boucle.
      for (const id of [...game.combat.combatants.keys()]) {
        const combatant = game.combat.combatants.get(id);
        if (!combatant?.parent) continue;
        await combatant.resetActivation();
        await combatant.onTurnStart();
      }
      await game.scenes.active.tokens.getName(name).update({ movementAction: null });
    }, REALISTIC.radiant);
  }
});

test('avec le fork d’Advanced Encounters, un pouvoir de sa liste garde son déplacement, en marche même en vol', async ({
  seated,
}) => {
  const { page } = seated;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  const fork = await page.evaluate(
    () =>
      typeof (game.modules.get('cosmere-advanced-encounters') as any)?.api?.registerMovement ===
      'function',
  );
  test.skip(!fork, 'Advanced Encounters amont : DEMO_ENCOUNTERS_MANIFEST donne le fork (#91)');

  // Le nom de l'action, retrouvé par son empreinte : il n'est pas écrit ici.
  const action = await page.evaluate(
    async ({ name, key }) => {
      const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
      token.control({ releaseOthers: true });
      await ui.ARGON.bind(token);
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

  const budget = () =>
    page.evaluate(
      (name) => ({
        ...game.combat.combatants
          .find((c: any) => c.actor.name === name)
          .getFlag('cosmere-advanced-encounters', 'remainingMovementFromLastAction'),
      }),
      REALISTIC.radiant,
    );

  try {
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
          await combatant.setFlag(
            'cosmere-advanced-encounters',
            'remainingMovementFromLastAction',
            {
              walk: 0,
              swim: 0,
              fly: 0,
              blink: 0,
            },
          );
          // Un déplacement au sol : la vitesse de marche, même en vol (fork #18).
          return game.actors.getName(name).system.movement.walk.rate.value as number;
        },
        { name: REALISTIC.radiant, mode },
      );

      await page
        .locator('.extended-combat-hud .action-element.item-button')
        .filter({ hasText: new RegExp(`^\\s*${action}\\s*$`, 'i') })
        .first()
        .click();
      // Les dialogues du système, lus sans se presser : la garde comptait de `useItem`.
      const dialog = page
        .locator('dialog button, .application button')
        .filter({ hasText: /^\s*(Continue|Roll)\s*$/i });
      for (let step = 0; step < 3; step++) {
        await page.waitForTimeout(step === 0 ? 2000 : 4000);
        if ((await dialog.count()) === 0) break;
        await dialog.last().click();
      }
      // Plus que le temps qu'il fallait à la garde pour remettre le budget à 0.
      await page.waitForTimeout(3000);

      const after = await budget();
      expect(after.walk).toBe(rate);
      expect(after.fly).toBe(0);
      await expect(
        page.locator('.cosmere-movement .cosmere-mode[data-mode="walk"] .cosmere-count-open'),
      ).not.toHaveText('0');
    }
  } finally {
    await page.evaluate(async (name) => {
      await game.combat.update({ round: 1, turn: null });
      // Relu par identifiant : Advanced Encounters peut recréer des combattants pendant la boucle.
      for (const id of [...game.combat.combatants.keys()]) {
        const combatant = game.combat.combatants.get(id);
        if (!combatant?.parent) continue;
        await combatant.resetActivation();
        await combatant.onTurnStart();
      }
      await game.scenes.active.tokens.getName(name).update({ movementAction: null });
    }, REALISTIC.radiant);
  }
});
