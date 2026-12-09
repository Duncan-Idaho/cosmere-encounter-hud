// Macros (#51, recette 3) : le vrai geste de la souris (mouvements et boutons, pas des événements
// fabriqués), du répertoire et de la barre de Foundry vers le panneau des macros du HUD.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { join, leave } from './foundry';
import { openHud } from './hud';

const makeMacro = (page: Page, name: string) =>
  page.evaluate(async (name) => {
    await game.user.update({ hotbar: {} });
    return (await Macro.create({ name, type: 'script', command: '' })).uuid as string;
  }, name);

const cleanUp = (page: Page, uuid: string) =>
  page.evaluate(async (uuid) => {
    await game.user.update({ hotbar: {} });
    await game.settings.set('enhancedcombathud', 'hideMacroPlayers', true);
    await (await fromUuid(uuid))?.delete();
  }, uuid);

const inHotbar = (page: Page, uuid: string) =>
  page.evaluate((u) => Object.values(game.user.hotbar).includes(fromUuidSync(u).id), uuid);

test('glisser une macro du répertoire sur le panneau des macros', async ({ gmSession }) => {
  const { page } = gmSession;
  const uuid = await makeMacro(page, 'Essai geste');
  try {
    const hud = await openHud(page);
    await page.evaluate(() => {
      ui.sidebar.expand();
      ui.sidebar.changeTab('macros', 'primary');
    });
    const entry = page.locator('#macros .directory-item.macro', { hasText: 'Essai geste' });
    await entry.dragTo(hud.locator('.cosmere-macro-panel'), { timeout: 8000 });
    await expect.poll(() => inHotbar(page, uuid)).toBe(true);
    await expect(hud.locator('.features-container.show')).toHaveCount(1);
    await expect(
      hud
        .locator(
          '.features-container.show .macro-element, .features-container.show .feature-element',
        )
        .filter({ hasText: 'Essai geste' }),
    ).toBeVisible();
  } finally {
    await cleanUp(page, uuid);
  }
});

// Avec la scène chargée (jeton, zone de déplacement, canvas), comme en jeu : le joueur.
test('glisser une macro du répertoire sur le panneau, scène chargée', async ({
  browser,
  baseURL,
  gm,
}) => {
  const uuid = await gm.evaluate(async () => {
    const macro = await Macro.create({
      name: 'Essai scène',
      type: 'script',
      command: '',
      ownership: { default: 2 },
    });
    return macro.uuid as string;
  });
  const session = await join(browser, baseURL!, DEMO.player, { canvas: true });
  const { page } = session;
  try {
    await page.evaluate(() => game.user.update({ hotbar: {} }));
    const hud = await openHud(page);
    await page.evaluate(() => {
      ui.sidebar.expand();
      ui.sidebar.changeTab('macros', 'primary');
    });
    const entry = page.locator('#macros .directory-item.macro', { hasText: 'Essai scène' });
    await entry.dragTo(hud.locator('.cosmere-macro-panel'), { timeout: 8000 });
    await expect.poll(() => inHotbar(page, uuid)).toBe(true);
    await expect(hud.locator('.features-container.show')).toHaveCount(1);
  } finally {
    await page.evaluate(() => game.user.update({ hotbar: {} })).catch(() => {});
    await leave(session);
    await gm.evaluate(async (u) => (await fromUuid(u))?.delete(), uuid);
  }
});
