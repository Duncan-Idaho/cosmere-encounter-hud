// Macros (#51) : déposer une macro sur le panneau des macros l'y range et l'ouvre ; elle se lance.
import { expect, test } from './fixtures';
import { attendreRepos, marquer } from './kit/foundry.mjs';
import { openHud } from './hud';

test('une macro déposée sur le panneau y apparaît, le panneau s’ouvre, la macro se lance', async ({
  gm: page,
  marque,
}) => {
  const uuid = await page.evaluate(
    async (mark) => {
      await game.user.update({ hotbar: {} });
      (window as any).__macroRan = 0;
      const macro = await Macro.create({
        name: 'Essai dépôt',
        type: 'script',
        command: 'window.__macroRan = (window.__macroRan ?? 0) + 1;',
        ...mark,
      });
      return macro.uuid as string;
    },
    marquer({}, marque),
  );
  try {
    const hud = await openHud(page);
    const panel = hud.locator('.cosmere-macro-panel');
    await expect(hud.locator('.features-container.show')).toHaveCount(0);

    // Un glisser-déposer depuis le répertoire ou la barre de Foundry emporte ces données.
    const drop = () =>
      panel.evaluate((element, uuid) => {
        const transfer = new DataTransfer();
        transfer.setData('text/plain', JSON.stringify({ type: 'Macro', uuid }));
        for (const type of ['dragover', 'drop']) {
          element.dispatchEvent(
            new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }),
          );
        }
      }, uuid);
    await drop();

    const button = hud
      .locator('.features-container.show .macro-element, .features-container.show .feature-element')
      .filter({
        hasText: 'Essai dépôt',
      });
    await expect(button).toBeVisible();
    await button.click();
    await expect.poll(() => page.evaluate(() => (window as any).__macroRan)).toBe(1);

    // Déposée une seconde fois, elle n'est pas rangée en double.
    await drop();
    expect(await attendreRepos(page)).toBe(true);
    const slots = await page.evaluate(
      (uuid) => Object.values(game.user.hotbar).filter((id) => id === fromUuidSync(uuid).id).length,
      uuid,
    );
    expect(slots).toBe(1);
  } finally {
    await page.evaluate(() => game.user.update({ hotbar: {} }));
  }
});
