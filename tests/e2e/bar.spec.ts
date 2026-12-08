// La barre d'actions (#27) : ordre des panneaux, boutons directs, +N avant la saisie de
// conversation ou la barre latérale, aux tailles d'écran de l'étude (#26).
// Avec canvas : la colonne de gauche, qui n'existe qu'avec un jeton, avance le début de la barre.
import type { Page } from '@playwright/test';
import { expect, test as base } from './fixtures';
import { DEMO } from './demo';
import { join, leave } from './foundry';
import { actionNames, openHud, openTokenHud, packButton, panel } from './hud';

const test = base.extend({
  gmSession: async ({ browser, baseURL }, use) => {
    const session = await join(browser, baseURL!, DEMO.gm, { canvas: true });
    await use(session);
    await leave(session);
  },
});

const SCREENS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];
/** `auto` : réglage par défaut d'Argon (hauteur / 2000) ; sinon l'échelle manuelle. */
const SCALES = ['auto', 0.5] as const;
/** Actions ajoutées pour remplir la barre, par coût. */
const EXTRA = [
  { type: 'act', value: 1, count: 14 },
  { type: 'act', value: 2, count: 5 },
  { type: 'act', value: 3, count: 1 },
  { type: 'fre', value: null, count: 3 },
  { type: 'rea', value: null, count: 4 },
];

async function addActions(gm: Page): Promise<string[]> {
  return gm.evaluate(
    async ({ name, extra }) => {
      const data = extra.flatMap(({ type, value, count }) =>
        Array.from({ length: count }, (_, i) => ({
          name: `Essai ${type}${value ?? ''} ${String(i).padStart(2, '0')}`,
          type: 'action',
          system: { activation: { type: 'utility', cost: { type, value } } },
        })),
      );
      const actor = game.actors.getName(name);
      const items = await actor.createEmbeddedDocuments('Item', data);
      return items.map((item: any) => item.id as string);
    },
    { name: DEMO.character, extra: EXTRA },
  );
}

/** Ce que la barre affiche, en pixels d'écran. */
function measure(page: Page) {
  return page.evaluate(() => {
    const hud = document.querySelector<HTMLElement>('.extended-combat-hud')!;
    const box = (element: Element) => element.getBoundingClientRect();
    const panels = [...hud.querySelectorAll<HTMLElement>('.action-hud > .actions-container')]
      .filter((element) => element.offsetWidth)
      .map((element) => ({ title: element.dataset.title!, rect: box(element) }));
    const obstacles = ['#chat-notifications #chat-message', '#sidebar'].flatMap((selector) => {
      const element = document.querySelector<HTMLElement>(selector);
      const rect = element && element.offsetWidth ? box(element) : null;
      return rect && rect.left > box(hud).left + 100 ? [rect.left] : [];
    });
    const small = hud.querySelector('.cosmere-cost-act1 .cosmere-column > *');
    const columns = [...hud.querySelectorAll('.cosmere-cost-panel')].map(
      (element) => element.querySelectorAll('.cosmere-column').length,
    );
    return {
      columns,
      widths: Object.fromEntries(panels.map((p) => [p.title, Math.round(p.rect.width)])),
      start: Math.round(panels[0]!.rect.left),
      titles: panels.map((p) => p.title),
      end: Math.max(...panels.map((p) => p.rect.right)),
      limit: Math.min(window.innerWidth, ...obstacles),
      small: small ? { width: box(small).width, height: box(small).height } : null,
      more: hud.querySelectorAll('.action-hud .cosmere-more').length,
      scale: Number(/scale\(([\d.]+)\)/.exec(hud.style.transform)![1]),
    };
  });
}

test('le tour en début de barre, des boutons directs et le coût une seule fois', async ({ gm }) => {
  const hud = await openHud(gm);

  const { titles } = await measure(gm);
  expect(titles[0]).toBe('Turn');
  expect(titles[1]).toBe('Strikes');
  expect(titles.at(-1)).toBe('Macro');
  await expect(panel(hud, '1 action').locator('.item-button').first()).toBeVisible();
  // Le titre du panneau est un glyphe ; le libellé du coût n'est repris sur aucun bouton.
  await expect(
    panel(hud, '1 action').locator('.action-element', { hasText: '1 action' }),
  ).toHaveCount(0);
  const column = hud.locator('.cosmere-turn-panel .cosmere-column');
  await expect(column).toHaveCount(1);
  // Le personnage de démonstration a son pack.
  await expect(packButton(hud)).toHaveCount(0);
});

test('le petit bouton pack, à côté de la valise, sur un acteur sans pack', async ({
  gm,
}, testInfo) => {
  const hud = await openHud(gm, DEMO.adversary);

  const [suitcase, pack] = await Promise.all([
    hud.locator('.player-button').first().boundingBox(),
    packButton(hud).boundingBox(),
  ]);
  expect(pack!.x).toBeGreaterThanOrEqual(suitcase!.x + suitcase!.width - 1);
  expect(pack!.width).toBeLessThan(suitcase!.width * 0.8);
  await gm.screenshot({ path: testInfo.outputPath('pack.png') });
});

test('rien ne passe sous la saisie ni la barre latérale, aux tailles de l’étude', async ({
  gm,
  gmSession,
}, testInfo) => {
  test.setTimeout(180_000);
  const added = await addActions(gm);
  const initial = gm.viewportSize()!;
  const report: object[] = [];
  try {
    await openTokenHud(gm);
    for (const screen of SCREENS) {
      await gm.setViewportSize(screen);
      for (const scale of SCALES) {
        for (const expanded of [false, true]) {
          await gm.evaluate(
            async ({ scale, expanded }) => {
              ui.sidebar.toggleExpanded(expanded);
              await game.settings.set('enhancedcombathud', 'autoScale', scale === 'auto');
              if (scale !== 'auto') await game.settings.set('enhancedcombathud', 'scale', scale);
              // Argon n'écoute pas le redimensionnement : le HUD se redessine à la main.
              ui.ARGON.setPosition();
              ui.ARGON.refresh();
            },
            { scale, expanded },
          );
          const label = `${screen.width}x${screen.height}-${scale}-${expanded ? 'depliee' : 'repliee'}`;
          await gm.waitForTimeout(1500);
          const m = await measure(gm);
          report.push({ label, ...m });
          console.log(label, JSON.stringify(m));
          // Rien ne dépasse, sauf quand une colonne par panneau, le minimum, ne tient déjà pas.
          const minimum = m.columns.every((count) => count === 1);
          if (!minimum) expect(m.end, label).toBeLessThanOrEqual(m.limit + 0.5);
          // La taille affichée suit l'échelle d'Argon : un petit bouton de 105 × 100.
          expect(m.small!.width).toBeCloseTo(105 * m.scale, 0);
          expect(m.small!.height).toBeCloseTo(100 * m.scale, 0);
          await gm.screenshot({ path: testInfo.outputPath(`barre-${label}.png`) });
        }
      }
    }

    // Les actions qui ne tiennent pas restent accessibles par +N, sans en perdre.
    await gm.setViewportSize(SCREENS[0]!);
    await gm.evaluate(() => {
      ui.sidebar.toggleExpanded(true);
      ui.ARGON.setPosition();
      ui.ARGON.refresh();
    });
    const hud = gm.locator('.extended-combat-hud');
    await expect.poll(async () => (await measure(gm)).more).toBeGreaterThan(0);
    await gm.waitForTimeout(1000);
    const names = await actionNames(hud, '1 action');
    expect(names.filter((name) => name.startsWith('Essai act1'))).toHaveLength(14);
    await panel(hud, '1 action').locator('.cosmere-more').click();
    await gm.waitForTimeout(500);
    await gm.screenshot({ path: testInfo.outputPath('barre-plus-ouvert.png') });
  } finally {
    await testInfo.attach('mesures', {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    });
    await gm.setViewportSize(initial);
    await gm.evaluate(
      async ({ name, ids }) => {
        await game.settings.set('enhancedcombathud', 'autoScale', true);
        await game.settings.set('enhancedcombathud', 'scale', 0.5);
        ui.sidebar.toggleExpanded(true);
        await game.actors.getName(name).deleteEmbeddedDocuments('Item', ids);
      },
      { name: DEMO.character, ids: added },
    );
  }
  expect(gmSession.errors.filter((error) => error.includes('cosmere-encounter-hud'))).toEqual([]);
});
