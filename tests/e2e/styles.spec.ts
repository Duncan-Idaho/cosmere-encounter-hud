// Argon 6 : le HUD dans les styles classique et compact (`hudStyle`), en captures à trois hauteurs d'écran
// (test-results/), pour décider du style compact. Sauté avant Argon 6.
import { expect, test } from './fixtures';
import { DEMO } from './demo';

const SIZES = [
  { width: 1350, height: 758 },
  { width: 1600, height: 900 },
  { width: 2560, height: 1440 },
];

test('styles d’Argon 6 : captures classique et compact', async ({ gm }, testInfo) => {
  const argon = await gm.evaluate(() => game.modules.get('enhancedcombathud').version as string);
  test.skip(Number.parseInt(argon, 10) < 6, `Argon ${argon} n'a qu'un style`);

  const setStyle = (style: string) =>
    gm.evaluate((value) => game.settings.set('enhancedcombathud', 'hudStyle', value), style);
  try {
    for (const style of ['classic', 'fantasy']) {
      await setStyle(style);
      for (const size of SIZES) {
        await gm.setViewportSize(size);
        await gm.evaluate(async (name) => {
          await ui.ARGON.bind(null);
          await ui.ARGON.bind(game.actors.getName(name));
        }, DEMO.character);
        await expect(gm.locator('.extended-combat-hud')).toBeVisible();
        // Laisser Argon finir sa mise en page (rangement de la barre en style compact).
        await gm.waitForTimeout(1500);
        await gm.screenshot({
          path: testInfo.outputPath(`${style}-${size.height}.png`),
        });
      }
    }
  } finally {
    await setStyle('classic');
  }
});
