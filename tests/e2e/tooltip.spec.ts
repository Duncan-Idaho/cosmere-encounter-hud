// Infobulles d'Argon : on y entre, on les fait défiler, rien ne reste ni ne se voit au travers.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MODULE_ID } from './demo';
import { actionButton, openHud } from './hud';

const shown = (page: Page) => page.locator('.ech-tooltip');
const description = (page: Page) => page.locator('.locked-tooltip .ech-tooltip-description');

/** Redessine le HUD à une hauteur de fenêtre (Argon n'écoute pas le redimensionnement). */
async function showAt(page: Page, height: number, auto: boolean): Promise<void> {
  await page.evaluate((auto) => game.settings.set('enhancedcombathud', 'autoScale', auto), auto);
  await page.setViewportSize({ width: 1600, height });
  await page.evaluate(() => {
    ui.ARGON.components.portrait.element.dataset.cehOld = '1';
    ui.ARGON.refresh();
  });
  await expect(page.locator('[data-ceh-old]')).toHaveCount(0);
  // Le reste du HUD se rend, puis la barre se range : le survol attend que les boutons soient en place.
  await page.waitForTimeout(500);
}

/** Survole « Brace » et remonte dans son infobulle comme le ferait une souris. */
async function enterTooltip(page: Page): Promise<{ x: number; y: number }> {
  const hud = page.locator('.extended-combat-hud');
  const brace = actionButton(hud, 'Brace');
  await page.mouse.move(800, 100);
  await brace.hover();
  await expect(page.locator('#tooltip .ech-tooltip')).toContainText('Brace');
  const from = (await brace.boundingBox())!;
  const x = from.x + from.width / 2;
  await page.mouse.move(x, from.y + 2);
  const box = (await page.locator('#tooltip .ech-tooltip-description').boundingBox())!;
  const target = { x, y: box.y + box.height / 2 };
  // Lentement : un pixel après l'autre à travers l'écart entre le bouton et l'infobulle.
  await page.mouse.move(target.x, target.y, { steps: Math.ceil(from.y - target.y) });
  return target;
}

const SCREENS = [
  { height: 758, auto: true },
  { height: 900, auto: true },
  { height: 1440, auto: true },
  { height: 758, auto: false },
];

test('on entre dans une infobulle et on la fait défiler ; elle part avec la souris', async ({
  gm,
  gmSession,
}, testInfo) => {
  await openHud(gm);
  try {
    for (const { height, auto } of SCREENS) {
      await showAt(gm, height, auto);
      await enterTooltip(gm);
      // Bien après le délai au bout duquel Foundry la fermait.
      await gm.waitForTimeout(1500);
      await expect(shown(gm)).toHaveCount(1);
      await expect(shown(gm)).toContainText('Brace');
      await expect(shown(gm)).toBeVisible();

      await gm.mouse.wheel(0, 120);
      await expect
        .poll(() => description(gm).evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);
      await gm.screenshot({
        path: testInfo.outputPath(`infobulle-${height}-${auto ? 'auto' : 'fixe'}.png`),
      });

      await gm.mouse.move(800, 100);
      await expect(shown(gm)).toBeHidden();
      await expect(gm.locator('.locked-tooltip')).toHaveCount(0);
    }
  } finally {
    await gm.evaluate(() => game.settings.set('enhancedcombathud', 'autoScale', true));
  }
  expect(gmSession.errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});

test('une infobulle où l’on est entré ne reste pas après un clic', async ({ gm }) => {
  await openHud(gm);
  await enterTooltip(gm);
  await expect(gm.locator('.locked-tooltip')).toHaveCount(1);

  // Juste à côté, trop près pour que Foundry la retire de lui-même.
  const box = (await gm.locator('.locked-tooltip .ech-tooltip').boundingBox())!;
  await gm.mouse.move(box.x + box.width + 5, box.y + 10);
  await gm.mouse.down();
  await expect(gm.locator('.locked-tooltip')).toHaveCount(0, { timeout: 200 });
  await gm.mouse.up();

  // Et quand le HUD se ferme sous elle.
  await openHud(gm);
  await enterTooltip(gm);
  await expect(gm.locator('.locked-tooltip')).toHaveCount(1);
  await gm.evaluate(() => ui.ARGON.bind(null));
  await expect(gm.locator('.locked-tooltip')).toHaveCount(0);
});

test('les boutons du HUD ne se voient pas à travers une infobulle', async ({ gm }) => {
  const hud = await openHud(gm);
  // Sans le panneau de tour, la première frappe est de nouveau sous la valise.
  await gm.addStyleTag({ content: '.cosmere-turn-panel { display: none !important; }' });
  await hud.locator('.actions-container [data-uuid]').first().hover();
  const tooltip = gm.locator('#tooltip .ech-tooltip');
  await expect(tooltip).toBeVisible();
  // La fin du fondu d'apparition.
  await gm.waitForTimeout(800);
  const area = (await tooltip.boundingBox())!;
  const valise = (await hud.locator('.player-button').first().boundingBox())!;
  // L'essai n'a de sens que si l'infobulle recouvre la valise.
  expect(area.x).toBeLessThan(valise.x);
  expect(area.y + area.height).toBeGreaterThan(valise.y + valise.height / 2);

  const clip = { ...valise, height: Math.min(valise.height, area.y + area.height - valise.y) };
  const before = await gm.screenshot({ clip, animations: 'disabled' });
  await gm.addStyleTag({
    content: '.extended-combat-hud .player-button { visibility: hidden !important; }',
  });
  const after = await gm.screenshot({ clip, animations: 'disabled' });
  expect(after.equals(before)).toBe(true);
});

/** Ce qui fait le « gras » et la lisibilité : la même chose avant et après l'entrée dans l'infobulle. */
const look = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        weight: style.fontWeight,
        lineHeight: style.lineHeight,
        color: style.color,
        family: style.fontFamily,
      };
    });

test('l’infobulle garde son style quand on y entre', async ({ gm }) => {
  await openHud(gm);
  try {
    for (const { height, auto } of SCREENS) {
      await showAt(gm, height, auto);
      const hud = gm.locator('.extended-combat-hud');
      await gm.mouse.move(800, 100);
      await actionButton(hud, 'Brace').hover();
      await expect(gm.locator('#tooltip .ech-tooltip')).toContainText('Brace');
      await gm.waitForTimeout(800);
      const parts = [
        '.ech-tooltip',
        '.ech-tooltip-description p',
        '.ech-tooltip-description strong',
      ];
      const before = await Promise.all(parts.map((part) => look(gm, `#tooltip ${part}`)));
      await enterTooltip(gm);
      await expect(gm.locator('.locked-tooltip')).toHaveCount(1);
      const after = await Promise.all(parts.map((part) => look(gm, `.locked-tooltip ${part}`)));
      expect(after).toEqual(before);
      await gm.mouse.move(800, 100);
      await expect(gm.locator('.locked-tooltip')).toHaveCount(0);
    }
  } finally {
    await gm.evaluate(() => game.settings.set('enhancedcombathud', 'autoScale', true));
  }
});

test('la formule de dégâts d’une frappe n’a plus de @', async ({ gm }) => {
  const hud = await openHud(gm);
  await gm.mouse.move(800, 100);
  await hud.locator('.actions-container [data-uuid]').first().hover();
  const tooltip = gm.locator('#tooltip .ech-tooltip');
  await expect(tooltip).toBeVisible();
  const damage = tooltip
    .locator('.ech-tooltip-details > div')
    .filter({ hasText: /Damage|Dégâts/i });
  await expect(damage).toHaveCount(1);
  const text = await damage.innerText();
  expect(text).not.toContain('@');
  expect(text).toMatch(/\d/);
});

test('le bouton de l’infobulle masque l’action de la barre ; un seul bouton les rétablit', async ({
  gm,
}, testInfo) => {
  const hud = await openHud(gm);
  const restore = hud.locator('.player-button:has(.ceh-restore-icon)');
  const sheet = hud.locator('.player-button:has(.fa-suitcase)');
  const size = async (button: Locator) => (await button.boundingBox())!;
  const hiddenIds = () =>
    gm.evaluate(() => game.settings.get('cosmere-encounter-hud', 'hiddenActions') as object);
  const reset = () =>
    gm.evaluate(() => game.settings.set('cosmere-encounter-hud', 'hiddenActions', {}));
  try {
    for (const { height, auto } of SCREENS) {
      await reset();
      await showAt(gm, height, auto);
      await expect(restore).toHaveCount(0);
      const sheetBox = await size(sheet);

      await enterTooltip(gm);
      const hide = gm.locator('.locked-tooltip .ceh-tooltip-hide');
      await expect(hide).toHaveAttribute('title', /Hide action|Masquer l’action/);
      // Taille affichée (échelle du HUD et `tooltipScale` compris) : assez grand pour être cliqué.
      const shown = (await hide.boundingBox())!;
      expect(shown.width).toBeGreaterThanOrEqual(16);
      expect(shown.width).toBeLessThanOrEqual(48);
      await gm.screenshot({
        path: testInfo.outputPath(`masquer-${height}-${auto ? 'auto' : 'fixe'}.png`),
      });
      await hide.click();
      await expect(gm.locator('.locked-tooltip')).toHaveCount(0);
      await expect(actionButton(hud, 'Brace')).toHaveCount(0);
      expect(Object.keys(await hiddenIds())).toHaveLength(1);

      // Le bouton de réaffichage : même taille que la valise, sans chevaucher ses voisins.
      await expect(restore).toHaveCount(1);
      const box = await size(restore);
      expect(box.width).toBeCloseTo(sheetBox.width, 0);
      expect(box.height).toBeCloseTo(sheetBox.height, 0);
      const buttons = await hud.locator('.portrait-hud .player-button').all();
      const boxes = await Promise.all(buttons.map(size));
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          const apart = a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1;
          const stacked = a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1;
          expect(apart || stacked).toBe(true);
        }
      }

      await restore.click();
      await expect(actionButton(hud, 'Brace')).toHaveCount(1);
      await expect(restore).toHaveCount(0);
      expect(await hiddenIds()).toEqual({});
    }
  } finally {
    await gm.evaluate(() => {
      game.settings.set('cosmere-encounter-hud', 'hiddenActions', {});
      game.settings.set('enhancedcombathud', 'autoScale', true);
    });
  }
});

test('une frappe n’a pas de bouton pour masquer', async ({ gm }) => {
  const hud = await openHud(gm);
  await gm.mouse.move(800, 100);
  await hud.locator('.actions-container [data-uuid]').first().hover();
  await expect(gm.locator('#tooltip .ech-tooltip')).toBeVisible();
  await expect(gm.locator('.ech-tooltip .ceh-tooltip-hide')).toHaveCount(0);
});
