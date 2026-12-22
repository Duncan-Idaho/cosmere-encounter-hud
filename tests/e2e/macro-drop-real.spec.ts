// Macros (#51, recette 3) : le vrai geste de la souris (mouvements et boutons, pas des événements
// fabriqués), du répertoire et de la barre de Foundry vers le panneau des macros du HUD.
import type { ConsoleMessage, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { attendreRepos, marquer } from './kit/foundry.mjs';
import { openHud } from './hud';

const makeMacro = (page: Page, name: string, marque: string) =>
  page.evaluate(
    async (data) => {
      await game.user.update({ hotbar: {} });
      return (await Macro.create(data)).uuid as string;
    },
    marquer({ name, type: 'script', command: '', ownership: { default: 2 } }, marque),
  );

const clearHotbar = (page: Page) => page.evaluate(() => game.user.update({ hotbar: {} }));

const inHotbar = (page: Page, uuid: string) =>
  page.evaluate((u) => Object.values(game.user.hotbar).includes(fromUuidSync(u).id), uuid);

test('glisser une macro du répertoire sur le panneau des macros', async ({ gm: page, marque }) => {
  const uuid = await makeMacro(page, 'Essai geste', marque);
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
    await clearHotbar(page);
  }
});

// Comme en jeu : le joueur.
test('glisser une macro du répertoire sur le panneau, scène chargée', async ({
  gm,
  player: page,
  marque,
}) => {
  const uuid = await makeMacro(gm, 'Essai scène', marque);
  try {
    await clearHotbar(page);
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
    await clearHotbar(page);
  }
});

// Recette 3 : une macro d'un compendium (id inconnu du monde) est d'abord importée dans le monde.
test('glisser une macro de compendium sur le panneau l’importe et la range', async ({
  gm: page,
}) => {
  // Les avertissements de compatibilité de Foundry passent par la console, pile comprise.
  const compatibility: string[] = [];
  const listen = (message: ConsoleMessage) => {
    if (
      /sourceId|cosmere-encounter-hud[^]*deprecat|deprecat[^]*cosmere-encounter-hud/i.test(
        message.text(),
      )
    )
      compatibility.push(message.text());
  };
  page.on('console', listen);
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
    expect(await attendreRepos(page)).toBe(true);
    expect(
      await page.evaluate(
        () => game.macros.filter((m: any) => m.name === 'Essai compendium').length,
      ),
    ).toBe(1);
    expect(compatibility).toEqual([]);
  } finally {
    page.off('console', listen);
    await page.evaluate(async (id) => {
      await game.user.update({ hotbar: {} });
      for (const m of game.macros.filter((m: any) => m.name === 'Essai compendium'))
        await m.delete();
      await game.packs.get(id)?.deleteCompendium();
    }, packId);
  }
});
