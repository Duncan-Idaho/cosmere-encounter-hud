// Le panneau de tour et les actions restantes : en joueur sur son personnage, en MJ sur le boss.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { glyphs, openTokenHud, settled } from './hud';
import { attendreRepos } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';

function turnPanel(page: Page) {
  const panel = page.locator('.cosmere-turn-panel');
  // Les deux boutons restent toujours là : l'état se lit au libellé et à l'aspect grisé.
  const button = (label: string) =>
    panel.locator('.action-element').filter({ has: page.getByText(label, { exact: true }) });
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

test('le joueur choisit sa vitesse, commence, dépense et finit son tour', async ({
  gm,
  player,
}) => {
  await openTokenHud(player, DEMO.character);
  const { panel, button, buttons } = turnPanel(player);
  const [start, end, done, fast, slow] = await Promise.all(
    ['start', 'end', 'done', 'fast', 'slow'].map((name) => label(player, name)),
  );

  // En tour lent : le boss doit d'abord jouer son tour rapide, « Commencer » est grisé, la vitesse
  // montre le mode actuel et reste libre.
  await expect(buttons).toHaveCount(2);
  await expect(button(slow!)).not.toHaveClass(/ceh-grayed/);
  await expect(button(start!)).toHaveClass(/ceh-grayed/);
  // Plus de pastilles dans le panneau : les glyphes de la colonne les remplacent.
  await expect(panel.locator('.action-pip, .cosmere-turn-pips')).toHaveCount(0);
  await expect.poll(() => glyphs(player, 'action')).toBe('3/3');
  expect(await glyphs(player, 'reaction')).toBe('1/1');

  // Grisé : le clic d'un joueur n'agit pas.
  await button(start!).click();
  expect(await gm.evaluate(() => game.combat.turn)).toBeNull();

  await button(slow!).click();
  await expect(button(fast!)).toBeVisible();
  await expect(button(start!)).not.toHaveClass(/ceh-grayed/);
  await expect.poll(() => glyphs(player, 'action')).toBe('2/2');

  // Entamées avant le tour : le MJ actif les rend au début (Advanced Encounters).
  await useAction(player, 'disengage');
  await expect.poll(() => glyphs(player, 'action')).toBe('1/2');

  await button(start!).click();
  await expect(button(end!)).toBeVisible();
  await expect(buttons).toHaveCount(2);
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
  // Tour joué : les deux boutons restent, grisés, « tour terminé » ; les glyphes restent.
  await expect(button(done!)).toHaveClass(/ceh-grayed/);
  await expect(button(fast!)).toHaveClass(/ceh-grayed/);
  await expect(buttons).toHaveCount(2);
  await expect.poll(() => gm.evaluate(() => game.combat.turn)).toBeNull();
  expect(await glyphs(player, 'action')).toBe('1/2');
  expect(await glyphs(player, 'reaction')).toBe('0/1');

  // « Forcer » (MJ seul par défaut) : le joueur ne reprend pas son tour joué, le MJ le peut.
  const current = () => gm.evaluate(() => game.combat.combatant?.actor.name ?? null);
  await button(done!).click();
  expect(await current()).toBeNull();
  await openTokenHud(gm, DEMO.character);
  await turnPanel(gm).button(done!).click();
  await expect.poll(current).toBe(DEMO.character);
  await expect(turnPanel(gm).button(end!)).toBeVisible();
});

test('la vitesse se ferme quand un PNJ rapide a commencé', async ({ gm, player }) => {
  await openTokenHud(player, DEMO.character);
  const { button } = turnPanel(player);
  const slow = await label(player, 'slow');

  // Le boss (PNJ rapide) commence : le PJ ne peut plus passer en rapide.
  await gm.evaluate(async () => {
    const boss = game.combat.combatants.find((c: any) => c.isBoss && c.turnSpeed === 'fast');
    await boss.markActivated();
  });
  await expect(button(slow!)).toHaveClass(/ceh-grayed/);
  await button(slow!).click();
  // Sans effet : toujours en tour lent.
  await expect(button(slow!)).toBeVisible();
  const speed = () =>
    gm.evaluate(
      (name) => game.combat.combatants.find((c: any) => c.actor.name === name).turnSpeed,
      DEMO.character,
    );
  expect(await speed()).toBe('slow');
});

test('le MJ force un bouton grisé selon le réglage', async ({ gm }) => {
  await openTokenHud(gm, DEMO.character);
  const { button } = turnPanel(gm);
  const start = await label(gm, 'start');
  const setForce = (value: string) =>
    gm.evaluate(([id, mode]) => game.settings.set(id!, 'forceGrayed', mode!), [MODULE_ID, value]);
  const current = () => gm.evaluate(() => game.combat.combatant?.actor.name ?? null);

  // Le boss n'a pas joué : « Commencer » est grisé pour le personnage lent.
  await expect(button(start)).toHaveClass(/ceh-grayed/);

  await setForce('none');
  await openTokenHud(gm, DEMO.character);
  await button(start).click();
  expect(await current()).toBeNull();

  await setForce('gm');
  await openTokenHud(gm, DEMO.character);
  await button(start).click();
  await expect.poll(current).toBe(DEMO.character);

  await setForce('gm');
});

test('le boss a un bouton par tour, chacun avec son état', async ({ gm, player }) => {
  await openTokenHud(gm, DEMO.boss);
  const { button, buttons } = turnPanel(gm);
  const [startFast, endFast, doneFast, startSlow, endSlow] = await Promise.all(
    ['startFast', 'endFast', 'doneFast', 'startSlow', 'endSlow'].map((name) => label(gm, name)),
  );

  // Deux boutons à la fois, sans choix de vitesse : le lent attend, grisé.
  await expect(buttons).toHaveCount(2);
  await expect(button(startFast!)).not.toHaveClass(/ceh-grayed/);
  await expect(button(startSlow!)).toHaveClass(/ceh-grayed/);
  const icons = await buttons.evaluateAll((elements) =>
    elements.map((element) => element.outerHTML.match(/icons\/svg\/[a-z-]+\.svg/)?.[0]),
  );
  expect(new Set(icons).size).toBe(2);
  // Aucun tour commencé : le HUD montre la dernière entrée, la lente (#94).
  await expect.poll(() => glyphs(gm, 'action')).toBe('3/3');

  await button(startFast!).click();
  await expect(button(endFast!)).toBeVisible();
  await expect.poll(() => glyphs(gm, 'action')).toBe('2/2');
  await button(endFast!).click();

  // Le tour rapide reste en place, terminé ; le lent attend le personnage, encore à jouer. Le HUD
  // montre le tour rapide jusqu'au début du lent, comme pour un personnage (#94).
  await expect(button(doneFast!)).toHaveClass(/ceh-grayed/);
  await expect.poll(() => glyphs(gm, 'action')).toBe('2/2');
  await expect(button(startSlow!)).toHaveClass(/ceh-grayed/);
  await expect(buttons).toHaveCount(2);

  // Le tour rapide du boss joué, le joueur peut commencer le sien : le HUD suit sans rouvrir.
  await openTokenHud(player, DEMO.character);
  const mine = turnPanel(player);
  await mine.button(await label(player, 'start')).click();
  await mine.button(await label(player, 'end')).click();

  await expect(button(startSlow!)).not.toHaveClass(/ceh-grayed/);
  await expect.poll(() => glyphs(gm, 'action')).toBe('2/2');
  await button(startSlow!).click();
  await expect(button(endSlow!)).toBeVisible();
  await expect.poll(() => glyphs(gm, 'action')).toBe('3/3');
});

test('le MJ force l’un ou l’autre tour du boss', async ({ gm }) => {
  await openTokenHud(gm, DEMO.boss);
  const { button } = turnPanel(gm);
  const [startFast, endFast, doneFast, startSlow, endSlow] = await Promise.all(
    ['startFast', 'endFast', 'doneFast', 'startSlow', 'endSlow'].map((name) => label(gm, name)),
  );
  const current = () => gm.evaluate(() => game.combat.combatant?.turnSpeed ?? null);

  // Début du tour lent hors phase.
  await button(startSlow!).click();
  await expect.poll(current).toBe('slow');
  await button(endSlow!).click();
  await expect.poll(current).toBeNull();

  // Puis le rapide, et sa reprise une fois joué.
  await button(startFast!).click();
  await expect.poll(current).toBe('fast');
  await button(endFast!).click();
  await expect.poll(current).toBeNull();
  await button(doneFast!).click();
  await expect.poll(current).toBe('fast');
});

/** Nombre de boutons d'action grisés et non grisés dans le panneau d'un coût. */
async function grayCount(page: Page, cost: string) {
  // Les actions du socle qui exigent quelque chose (être à terre, inconscient, soigneur) restent grisées pendant le tour.
  const own = { hasNotText: /Stand Up|Regain Consciousness|Treat \(Medicine\)/ };
  const total = await page.locator(`.cosmere-cost-${cost} .item-button`).filter(own).count();
  const grayed = await page
    .locator(`.cosmere-cost-${cost} .item-button.ceh-grayed`)
    .filter(own)
    .count();
  return { total, grayed };
}

/** Les frappes (une action) : panneau d'actions qui n'est pas un panneau de coût. */
async function strikeCount(page: Page) {
  const panel = '.actions-container:not(.cosmere-cost-panel)';
  const total = await page.locator(`${panel} .item-button[data-uuid]`).count();
  const grayed = await page.locator(`${panel} .item-button[data-uuid].ceh-grayed`).count();
  return { total, grayed };
}

test('les boutons d’action se grisent selon le tour et les actions restantes', async ({
  player,
}) => {
  await openTokenHud(player, DEMO.character);
  const { button } = turnPanel(player);
  const [start, end] = await Promise.all(['start', 'end'].map((name) => label(player, name)));
  const allGrayed = async (cost: string) => {
    const { total, grayed } = await grayCount(player, cost);
    expect(total).toBeGreaterThan(0);
    return grayed === total;
  };
  const noneGrayed = async (cost: string) => (await grayCount(player, cost)).grayed === 0;

  // Hors du tour : les actions sont grisées, la réaction non.
  await expect.poll(() => allGrayed('act1')).toBe(true);
  expect(await noneGrayed('reaction')).toBe(true);
  // Les frappes de mêlée non plus : avec la réaction, elles valent une Reactive Strike. Celles à distance sont grisées.
  const ranged = await player.evaluate(
    (name) =>
      game.actors
        .getName(name)
        .items.filter((i: any) => i.system.equipped && i.system.attack?.type === 'ranged')
        .length as number,
    DEMO.character,
  );
  await expect.poll(async () => (await strikeCount(player)).grayed).toBe(ranged);
  await expect(player.locator('.item-button[data-uuid].ceh-reaction').first()).toBeVisible();

  // Le boss joue d'abord ; le joueur passe en rapide et commence : tout se dégrise.
  await button((await label(player, 'slow'))!).click();
  await button(start!).click();
  await expect(button(end!)).toBeVisible();
  await expect.poll(() => noneGrayed('act1')).toBe(true);
  expect(await noneGrayed('act2')).toBe(true);
  await expect.poll(async () => (await strikeCount(player)).grayed).toBe(0);

  // Une action dépensée : il en reste une, les actions à deux se grisent.
  await useAction(player, 'disengage');
  await expect.poll(() => glyphs(player, 'action')).toBe('1/2');
  await expect.poll(() => allGrayed('act2')).toBe(true);
  expect(await noneGrayed('act1')).toBe(true);

  // La réaction dépensée : grisée ; le MJ peut encore forcer (réglage par défaut), pas le joueur.
  await useAction(player, 'dodge');
  await expect.poll(() => allGrayed('reaction')).toBe(true);

  // Fin du tour : tout est grisé, les frappes aussi, la réaction étant dépensée.
  await button(end!).click();
  await expect.poll(() => allGrayed('act1')).toBe(true);
  expect(await allGrayed('reaction')).toBe(true);
  await expect
    .poll(async () => {
      const { total, grayed } = await strikeCount(player);
      return total > 0 && grayed === total;
    })
    .toBe(true);
});

test('Surprised ou Unconscious : tour rapide grisé, refusé ou averti selon le réglage', async ({
  gm,
  player,
}) => {
  await openTokenHud(player, DEMO.character);
  const { button } = turnPanel(player);
  const slow = await label(player, 'slow');
  const speed = button(slow);
  const setUsability = (value: string) =>
    gm.evaluate(
      (v) => game.settings.set('cosmere-advanced-encounters', 'checkActionUsability', v),
      value,
    );
  const setForce = (value: string) =>
    gm.evaluate(([id, mode]) => game.settings.set(id!, 'forceGrayed', mode!), [MODULE_ID, value]);
  const setStatus = (id: string, on: boolean) =>
    gm.evaluate(
      async ({ name, id, on }) => {
        const actor = game.actors.getName(name);
        await actor.toggleStatusEffect(id, { active: on });
      },
      { name: DEMO.character, id, on },
    );
  const turnSpeed = () =>
    gm.evaluate(
      (name) => game.combat.combatants.find((c: any) => c.actor.name === name).turnSpeed,
      DEMO.character,
    );

  try {
    for (const status of ['surprised', 'unconscious']) {
      await setUsability('block');
      await setStatus(status, true);
      await expect(speed).toHaveClass(/ceh-grayed/);
      await expect(speed).toHaveAttribute('data-tooltip', /.+/);
      await speed.click();
      expect(await turnSpeed()).toBe('slow');

      // « warn » n'ouvre rien à un joueur que le réglage « forcer » (MJ seul) n'autorise pas.
      await setUsability('warn');
      await speed.click();
      expect(await attendreRepos(player)).toBe(true);
      expect(await turnSpeed()).toBe('slow');

      await setForce('all');
      await expect(speed).toHaveClass(/ceh-grayed/);
      await settled(player);
      await speed.click();
      await expect.poll(turnSpeed).toBe('fast');
      await setForce('gm');
      await gm.evaluate(async (name) => {
        const c = game.combat.combatants.find((c: any) => c.actor.name === name);
        if (c.turnSpeed === 'fast') await c.toggleTurnSpeed();
      }, DEMO.character);

      await setStatus(status, false);
      await expect(speed).not.toHaveClass(/ceh-grayed/);
    }
  } finally {
    await setForce('gm');
    await setUsability('warn');
    for (const id of ['surprised', 'unconscious']) await setStatus(id, false);
  }
});

/** « Qui peut utiliser un bouton grisé » : le clic d'un tour rapide interdit le suit, en MJ comme en joueur. */
for (const role of ['gm', 'player'] as const) {
  for (const force of ['none', 'gm', 'all'] as const) {
    const allowed = force === 'all' || (force === 'gm' && role === 'gm');
    test(`Surprised, réglage ${force}, ${role} : le clic ${allowed ? 'agit' : 'n’agit pas'}`, async ({
      gm,
      player,
    }) => {
      const page = role === 'gm' ? gm : player;
      const setForce = (value: string) =>
        gm.evaluate(
          ([id, mode]) => game.settings.set(id!, 'forceGrayed', mode!),
          [MODULE_ID, value],
        );
      const surprised = (on: boolean) =>
        gm.evaluate(
          async ({ name, on }) => {
            await game.actors.getName(name).toggleStatusEffect('surprised', { active: on });
          },
          { name: DEMO.character, on },
        );
      const state = () =>
        gm.evaluate((name) => {
          const c = game.combat.combatants.find((c: any) => c.actor.name === name);
          return [c.turnSpeed, game.combat.combatant?.id === c.id];
        }, DEMO.character);
      const click = async (name: string) => {
        const target = turnPanel(page).button(await label(page, name));
        await expect(target).toHaveClass(/ceh-grayed/);
        await settled(page);
        await target.click();
        expect(await attendreRepos(page)).toBe(true);
        expect(await attendreRepos(gm)).toBe(true);
      };

      try {
        await setForce(force);
        await surprised(true);
        // Le bouton de vitesse, vers le rapide.
        await openTokenHud(page, DEMO.character);
        await click('slow');
        expect(await state()).toEqual([allowed ? 'fast' : 'slow', false]);

        // Le bouton « Commencer » d'un tour rapide, premier de sa phase : seul Surprised le grise.
        await gm.evaluate(async (name) => {
          const c = game.combat.combatants.find((c: any) => c.actor.name === name);
          if (c.turnSpeed !== 'fast') await c.toggleTurnSpeed();
        }, DEMO.character);
        await openTokenHud(page, DEMO.character);
        await click('start');
        expect(await state()).toEqual(['fast', allowed]);
      } finally {
        await surprised(false);
        await setForce('gm');
      }
    });
  }
}
