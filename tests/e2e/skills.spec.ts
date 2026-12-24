// Tiroir des compétences : contenu, jet, valeurs à jour, tout visible sur un écran bas.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { marquer } from './kit/foundry.mjs';

const drawer = (page: Page) => page.locator('.extended-combat-hud .ceh-skills');
const skill = (page: Page, id: string) => drawer(page).locator(`.ceh-skill[data-skill="${id}"]`);

async function openDrawer(page: Page): Promise<void> {
  await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
  // Le premier onglet : Argon 5 et 6 ajoutent celui des états.
  await drawer(page).locator('.ability-toggle li[data-index="0"]').click();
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

/** Le dernier message du chat, tel que le monde le tient. */
const lastMessage = (page: Page) =>
  page.evaluate(() => {
    const message = game.messages.contents.at(-1) as any;
    return {
      speaker: message.speaker.alias as string,
      actor: message.speaker.actor as string,
      flavor: message.flavor as string,
      formula: message.rolls[0]?.formula as string,
      plotDie: !!message.rolls[0]?.dice[0]?.isPlotDie,
      whisper: message.whisper.length as number,
    };
  });

for (const who of ['gm', 'player'] as const) {
  test(`dé d’intrigue seul : lancé au nom de l’acteur affiché (${who})`, async ({ gm, player }) => {
    const page = who === 'gm' ? gm : player;
    // Le MJ joue l'adversaire, le joueur son personnage.
    const name = who === 'gm' ? DEMO.adversary : DEMO.character;
    await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), name);
    await drawer(page).locator('.ability-toggle li[data-index="0"]').click();
    const button = drawer(page).locator('.ceh-plot-die');
    await expect(button).toBeInViewport();

    await button.hover();
    await expect(page.locator('#tooltip')).toContainText('1dp');

    const id = await page.evaluate((name) => game.actors.getName(name).id as string, name);
    // Le mode de jet a changé de réglage et de valeurs en V14.
    const v14 = await page.evaluate(() => game.release.generation >= 14);
    const setting = v14 ? 'messageMode' : 'rollMode';
    const [everyone, gmOnly] = v14 ? ['public', 'gm'] : ['publicroll', 'gmroll'];
    const setMode = (mode: string) =>
      page.evaluate(([key, mode]) => game.settings.set('core', key!, mode!), [setting, mode]);
    const initial = await page.evaluate((key) => game.settings.get('core', key) as string, setting);
    try {
      for (const mode of [everyone!, gmOnly!]) {
        await setMode(mode);
        const before = await page.evaluate(() => game.messages.size);
        await button.click();
        await expect.poll(() => page.evaluate(() => game.messages.size)).toBe(before + 1);
        const message = await lastMessage(page);
        expect(message).toMatchObject({ actor: id, formula: '1dp', plotDie: true });
        expect(message.speaker).toBe(name);
        expect(message.flavor).toBeTruthy();
        expect(message.whisper > 0).toBe(mode === gmOnly);
      }
    } finally {
      await setMode(initial);
    }
  });
}

/** Chaque compétence est entièrement visible dans le panneau, que rien ne fait défiler. */
async function expectAllVisible(page: Page, count: number): Promise<void> {
  // Le premier : Argon 5 et 6 ajoutent l'onglet des états.
  const panel = drawer(page).locator('.collapsible-panel').first();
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

/** Redessine le HUD à une hauteur de fenêtre, et attend l'échelle qu'Argon doit lui donner. */
async function showAt(page: Page, height: number, scale: number): Promise<void> {
  await page.setViewportSize({ width: 1600, height });
  // Un témoin sur l'ancien tiroir : ne rien mesurer avant que le nouveau l'ait remplacé.
  await page.evaluate(() => {
    ui.ARGON.components.drawer.element.dataset.cehOld = '1';
    ui.ARGON.refresh();
  });
  await expect(page.locator('[data-ceh-old]')).toHaveCount(0);
  await expect(skill(page, 'all')).toBeVisible();
  // 375 px : la largeur du tiroir avant échelle.
  await expect
    .poll(async () => Math.round((await drawer(page).boundingBox())?.width ?? 0))
    .toBe(Math.round(375 * scale));
}

/** La taille affichée, échelle comprise, de l'icône et du modificateur. */
const displayed = (page: Page) =>
  skill(page, 'ath').evaluate((cell) => ({
    icon: cell.querySelector('i')!.getBoundingClientRect().height,
    modifier: cell.querySelector('.ceh-skill-mod')!.getBoundingClientRect().height,
  }));

const SCREENS = [
  { height: 758, auto: true, scale: 758 / 2000 },
  { height: 1080, auto: true, scale: 1080 / 2000 },
  { height: 1440, auto: true, scale: 1440 / 2000 },
  // Sans l'échelle automatique, au réglage par défaut d'Argon.
  { height: 758, auto: false, scale: 0.5 },
];

test('tiroir des compétences : surges, tout visible et lisible à plusieurs tailles', async ({
  gm,
  marque,
}, testInfo) => {
  await openDrawer(gm);
  const core = (await actorSkills(gm)).length;
  await expect(skill(gm, 'all')).toHaveCount(0);

  try {
    // Un pouvoir débloque la compétence de son identifiant : un quatrième groupe.
    await gm.evaluate(
      ({ name, power }) => game.actors.getName(name).createEmbeddedDocuments('Item', [power]),
      {
        name: DEMO.character,
        power: marquer({ name: 'Pouvoir d’essai', type: 'power', system: { id: 'all' } }, marque),
      },
    );
    await expect(skill(gm, 'all')).toBeVisible();
    const skills = drawer(gm).locator('.collapsible-panel').first();
    await expect(skills.locator('.ability-title:has(span)')).toHaveCount(4);
    // Deux compétences formées, pour que les captures montrent les deux états.
    await setRank(gm, 'lwp', 2);
    await setRank(gm, 'prc', 1);
    await expect(skill(gm, 'prc')).not.toHaveClass(/ceh-untrained/);

    for (const { height, auto, scale } of SCREENS) {
      await gm.evaluate((auto) => game.settings.set('enhancedcombathud', 'autoScale', auto), auto);
      await showAt(gm, height, scale);
      await expectAllVisible(gm, core + 1);
      await expect(drawer(gm).locator('.ceh-plot-die')).toBeInViewport({ ratio: 0.99 });
      const size = await displayed(gm);
      expect(size.icon).toBeCloseTo(44 * scale, 0);
      // Un chiffre de moins de 10 px ne se lit pas.
      expect(size.modifier).toBeGreaterThan(10);
      await gm.screenshot({
        path: testInfo.outputPath(`tiroir-${height}-${auto ? 'auto' : 'fixe'}.png`),
      });
    }
  } finally {
    await gm.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      await actor.update({ 'system.skills.lwp.rank': 0, 'system.skills.prc.rank': 0 });
      const ids = actor.items.filter((i: any) => i.type === 'power').map((i: any) => i.id);
      await actor.deleteEmbeddedDocuments('Item', ids);
    }, DEMO.character);
  }
  // Le pouvoir parti, son groupe s'en va.
  await expect(skill(gm, 'all')).toHaveCount(0);
});
