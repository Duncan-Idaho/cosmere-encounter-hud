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

// Recette 3 : une macro d'un compendium (id inconnu du monde) est d'abord importée dans le monde.
test('glisser une macro de compendium sur le panneau l’importe et la range', async ({
  gmSession,
}) => {
  const { page } = gmSession;
  // Les avertissements de compatibilité de Foundry passent par la console, pile comprise.
  const compatibility: string[] = [];
  page.on('console', (message) => {
    if (
      /sourceId|cosmere-encounter-hud[^]*deprecat|deprecat[^]*cosmere-encounter-hud/i.test(
        message.text(),
      )
    )
      compatibility.push(message.text());
  });
  const packId = await page.evaluate(async () => {
    await game.user.update({ hotbar: {} });
    const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
      name: 'essai-macros',
      label: 'Essai macros',
      type: 'Macro',
      packageType: 'world',
    });
    await Macro.create(
      { name: 'Essai compendium', type: 'script', command: '' },
      { pack: pack.collection },
    );
    return pack.collection as string;
  });
  try {
    const hud = await openHud(page);
    await page.evaluate((id) => game.packs.get(id).render(true), packId);
    const entry = page
      .locator('.application', { hasText: 'Essai macros' })
      .locator('li.directory-item[data-entry-id]', { hasText: 'Essai compendium' });
    await entry.dragTo(hud.locator('.cosmere-macro-panel'), { timeout: 8000 });
    await expect(
      hud
        .locator(
          '.features-container.show .macro-element, .features-container.show .feature-element',
        )
        .filter({ hasText: 'Essai compendium' }),
    ).toBeVisible();
    // Deux dépôts : une seule macro importée.
    await entry.dragTo(hud.locator('.cosmere-macro-panel'), { timeout: 8000 });
    // Le dépôt est asynchrone : lui laisser le temps de créer un doublon.
    await page.waitForTimeout(1000);
    expect(
      await page.evaluate(
        () => game.macros.filter((m: any) => m.name === 'Essai compendium').length,
      ),
    ).toBe(1);
    expect(compatibility).toEqual([]);
  } finally {
    await page.evaluate(async (id) => {
      await game.user.update({ hotbar: {} });
      for (const m of game.macros.filter((m: any) => m.name === 'Essai compendium'))
        await m.delete();
      await game.packs.get(id)?.deleteCompendium();
    }, packId);
  }
});
