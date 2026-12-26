// Onglet des états d'Argon 5 et 6 (V14) : un état simple d'un clic, Épuisé niveau par niveau.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { openHud, settled } from './hud';

const drawer = (page: Page) => page.locator('.extended-combat-hud .ceh-skills');
const condition = (page: Page, name: string) =>
  drawer(page).locator('.drawer-toggle').filter({ hasText: name });

const statuses = (page: Page) =>
  page.evaluate((name) => {
    const actor = game.actors.getName(name);
    const exhausted = actor.appliedEffects
      .filter((effect: any) => effect.statuses.has('exhausted'))
      .reduce((total: number, effect: any) => total + effect.stacks, 0);
    return { focused: actor.statuses.has('focused') as boolean, exhausted: exhausted as number };
  }, DEMO.character);

const clear = (page: Page) =>
  page.evaluate(async (name) => {
    const actor = game.actors.getName(name);
    const ids = actor.effects
      .filter((effect: any) => effect.statuses.has('exhausted') || effect.statuses.has('focused'))
      .map((effect: any) => effect.id);
    await actor.deleteEmbeddedDocuments('ActiveEffect', ids);
  }, DEMO.character);

for (const who of ['gm', 'player'] as const) {
  test(`onglet des états : un clic, et Épuisé par niveaux (${who})`, async ({ gm, player }) => {
    const page = who === 'gm' ? gm : player;
    const argon = await page.evaluate(
      () => game.modules.get('enhancedcombathud').version as string,
    );
    test.skip(Number.parseInt(argon, 10) < 5, `Argon ${argon} n'a pas d'onglet des états`);

    await clear(gm);
    await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
    // L'onglet des états a une icône ; celui des compétences, un titre.
    await drawer(page).locator('.ability-toggle li.ability-toggle-icon').click();
    const exhausted = condition(page, 'Exhausted');
    await expect(exhausted).toBeInViewport();

    try {
      await condition(page, 'Focused').click();
      await expect.poll(() => statuses(page)).toEqual({ focused: true, exhausted: 0 });
      await condition(page, 'Focused').click();
      await expect.poll(() => statuses(page)).toEqual({ focused: false, exhausted: 0 });

      await exhausted.click();
      await expect.poll(() => statuses(page)).toEqual({ focused: false, exhausted: 1 });
      await exhausted.click();
      await expect.poll(() => statuses(page)).toEqual({ focused: false, exhausted: 2 });
      // Le niveau s'affiche comme sur la fiche : une pénalité.
      await expect(exhausted.locator('.drawer-toggle-level')).toHaveText('-2');

      await exhausted.click({ button: 'right' });
      await expect.poll(() => statuses(page)).toEqual({ focused: false, exhausted: 1 });
      await exhausted.click({ button: 'right' });
      await expect.poll(() => statuses(page)).toEqual({ focused: false, exhausted: 0 });
      await expect(exhausted.locator('.drawer-toggle-level')).toHaveCount(0);
    } finally {
      await clear(gm);
    }
  });
}

test('onglet des états : lisible à 768 px de haut, sans défilement', async ({ gm }) => {
  const argon = await gm.evaluate(() => game.modules.get('enhancedcombathud').version as string);
  test.skip(Number.parseInt(argon, 10) < 5, `Argon ${argon} n'a pas d'onglet des états`);

  const initial = gm.viewportSize()!;
  try {
    await gm.setViewportSize({ width: 1366, height: 768 });
    for (const scale of [null, 0.5]) {
      await gm.evaluate(async (value) => {
        await game.settings.set('enhancedcombathud', 'autoScale', value === null);
        if (value !== null) await game.settings.set('enhancedcombathud', 'scale', value);
        ui.ARGON._lastExpandedDrawer = null;
      }, scale);
      await openHud(gm);
      await settled(gm);
      await drawer(gm).locator('.ability-toggle li.ability-toggle-icon').click();
      const focused = condition(gm, 'Focused');
      await expect(focused).toBeInViewport();
      // Argon seul : 10,8 px par rangée. La hauteur du tiroir est animée : la mesure attend qu'elle soit posée.
      const measure = () =>
        focused.evaluate((row) => {
          const panel = row.closest('.collapsible-panel')!;
          return {
            tall: row.getBoundingClientRect().height >= 16,
            scroll: panel.scrollHeight > panel.clientHeight,
          };
        });
      await expect
        .poll(measure, `échelle ${scale ?? 'auto'}`)
        .toEqual({ tall: true, scroll: false });
    }
  } finally {
    await gm.setViewportSize(initial);
  }
});
