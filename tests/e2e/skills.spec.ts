// Tiroir des compétences : contenu, jet, valeurs à jour, tout visible sur un écran bas.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';

const drawer = (page: Page) => page.locator('.extended-combat-hud .ceh-skills');
const skill = (page: Page, id: string) => drawer(page).locator(`.ceh-skill[data-skill="${id}"]`);

async function openDrawer(page: Page): Promise<void> {
  await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
  await drawer(page).locator('.ability-toggle li').click();
  await expect(skill(page, 'ath')).toBeInViewport();
}

/** Le nom, le modificateur et le rang de chaque compétence du tronc, tels que l'acteur les a. */
const actorSkills = (page: Page) =>
  page.evaluate((name) => {
    const { skills } = game.actors.getName(name).system;
    return Object.entries<any>(CONFIG.COSMERE.skills)
      .filter(([, config]) => config.core)
      .map(([id, config]) => ({
        id,
        name: game.i18n.localize(config.label) as string,
        mod: skills[id].mod.value as number,
        rank: skills[id].rank as number,
      }));
  }, DEMO.character);

const setRank = (page: Page, id: string, rank: number) =>
  page.evaluate(
    ({ name, id, rank }) =>
      game.actors.getName(name).update({ [`system.skills.${id}.rank`]: rank }),
    { name: DEMO.character, id, rank },
  );

for (const who of ['gm', 'player'] as const) {
  test(`tiroir des compétences : à jour et cliquable (${who})`, async ({ gm, player }) => {
    const page = who === 'gm' ? gm : player;
    await openDrawer(page);

    const skills = await actorSkills(page);
    await expect(drawer(page).locator('.ceh-skill')).toHaveCount(skills.length);
    for (const { id, name, mod } of skills) {
      await expect(skill(page, id)).toHaveText(`+${mod}`);
      await expect(skill(page, id)).toHaveAttribute('data-tooltip-text', new RegExp(`^${name} : `));
    }

    // Rang modifié : le tiroir suit, sans que le HUD soit redessiné, et reste ouvert.
    const before = skills.find(({ id }) => id === 'ath')!;
    expect(before.rank).toBe(0);
    await expect(skill(page, 'ath')).toHaveClass(/ceh-untrained/);
    await page.evaluate(() => (ui.ARGON.components.portrait.element.dataset.cehMarker = '1'));
    try {
      await setRank(page, 'ath', 2);
      await expect(skill(page, 'ath')).toHaveText(`+${before.mod + 2}`);
      await expect(skill(page, 'ath')).not.toHaveClass(/ceh-untrained/);
      await expect(skill(page, 'ath')).toHaveAttribute(
        'data-tooltip-text',
        new RegExp(` 2 = \\+${before.mod + 2}$`),
      );
      await expect(skill(page, 'ath')).toBeInViewport();
      await expect(page.locator('[data-ceh-marker="1"]')).toHaveCount(1);
    } finally {
      await setRank(page, 'ath', before.rank);
    }
    await expect(skill(page, 'ath')).toHaveText(`+${before.mod}`);

    await skill(page, 'ath').hover();
    await expect(page.locator('#tooltip')).toContainText(before.name);

    // Le clic ouvre le test de compétence du système.
    await skill(page, 'ath').click();
    const dialog = page.locator('.application', { hasText: before.name }).last();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
  });
}

/** Chaque compétence est entièrement visible dans le panneau, que rien ne fait défiler. */
async function expectAllVisible(page: Page, count: number): Promise<void> {
  const panel = drawer(page).locator('.collapsible-panel');
  await expect(drawer(page).locator('.ceh-skill')).toHaveCount(count);
  await expect
    .poll(() =>
      panel.evaluate((element) => {
        const cells = [...element.querySelectorAll('.ceh-skill')];
        const hidden = cells.filter((cell) => {
          const { x, y, width, height } = cell.getBoundingClientRect();
          // En haut comme en bas : dans l'écran, et rien par-dessus.
          return [y + 1, y + height - 1].some(
            (line) => !cell.contains(document.elementFromPoint(x + width / 2, line)),
          );
        });
        return {
          overflow: Math.max(0, element.scrollHeight - element.clientHeight),
          hidden: hidden.map((cell) => (cell as HTMLElement).dataset.skill),
        };
      }),
    )
    .toEqual({ overflow: 0, hidden: [] });
}

test('tiroir des compétences : surges, et dernière rangée visible à 758 px de haut', async ({
  gm,
  gmSession,
}, testInfo) => {
  await gm.setViewportSize({ width: 1600, height: 758 });
  await openDrawer(gm);
  const core = (await actorSkills(gm)).length;
  await expect(skill(gm, 'all')).toHaveCount(0);
  await expectAllVisible(gm, core);

  try {
    // Un pouvoir débloque sa compétence : un quatrième groupe.
    await gm.evaluate(async (name) => {
      await game.actors
        .getName(name)
        .createEmbeddedDocuments('Item', [
          { name: 'Pouvoir d’essai', type: 'power', system: { id: 'all' } },
        ]);
    }, DEMO.character);
    await expect(skill(gm, 'all')).toBeVisible();
    await expect(drawer(gm).locator('.collapsible-panel .ability-title')).toHaveCount(4);
    await expectAllVisible(gm, core + 1);
    await testInfo.attach('tiroir-758', {
      body: await gm.screenshot(),
      contentType: 'image/png',
    });
    await gm.screenshot({ path: testInfo.outputPath('tiroir-758.png') });

    // Sans l'échelle automatique d'Argon (taille réelle), le cas le plus serré.
    await gm.evaluate(async () => {
      await game.settings.set('enhancedcombathud', 'scale', 1);
      await game.settings.set('enhancedcombathud', 'autoScale', false);
    });
    // Le HUD est redessiné en différé : attendre qu'il soit à l'échelle 1 (375 px de large).
    await expect
      .poll(async () => Math.round((await drawer(gm).boundingBox())?.width ?? 0))
      .toBe(375);
    await expect(skill(gm, 'all')).toBeVisible();
    await expectAllVisible(gm, core + 1);
    await gm.screenshot({ path: testInfo.outputPath('tiroir-758-echelle-1.png') });
  } finally {
    await gm.evaluate(async (name) => {
      await game.settings.set('enhancedcombathud', 'autoScale', true);
      const actor = game.actors.getName(name);
      const ids = actor.items.filter((i: any) => i.type === 'power').map((i: any) => i.id);
      await actor.deleteEmbeddedDocuments('Item', ids);
    }, DEMO.character);
  }

  await expect(skill(gm, 'all')).toHaveCount(0);
  expect(gmSession.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});
