// Argon 6 : le style compact n'est pas pris en charge (#101). Le MJ garde le classique, et le dialogue d'accueil
// d'Argon, qui le propose, est fermé. Sauté avant Argon 6.
import { expect, test } from './fixtures';
import { attendrePret, attendreRepos } from './kit/foundry.mjs';

const style = (page: import('@playwright/test').Page) =>
  page.evaluate(() => game.settings.get('enhancedcombathud', 'hudStyle') as string);

test('style compact d’Argon 6 : refusé, et non proposé au MJ', async ({ gm }) => {
  const argon = await gm.evaluate(() => game.modules.get('enhancedcombathud').version as string);
  test.skip(Number.parseInt(argon, 10) < 6, `Argon ${argon} n'a qu'un style`);

  // Choisi dans les réglages : remis au classique, le MJ est prévenu.
  await gm.evaluate(() => game.settings.set('enhancedcombathud', 'hudStyle', 'fantasy'));
  await expect.poll(() => style(gm)).toBe('classic');
  await expect(gm.locator('#notifications .notification')).toContainText(['compact']);

  // Monde neuf pour Argon : le dialogue d'accueil s'ouvre au chargement ; le HUD le ferme.
  await gm.evaluate(() => game.settings.set('enhancedcombathud', 'styleOnboarding', false));
  await gm.reload();
  await attendrePret(gm);
  await expect
    .poll(() => gm.evaluate(() => game.settings.get('enhancedcombathud', 'styleOnboarding')))
    .toBe(true);
  expect(await attendreRepos(gm)).toBe(true);
  await expect(gm.locator('.ech-onboarding')).toHaveCount(0);
  expect(await style(gm)).toBe('classic');
});
