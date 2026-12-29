// La remise à zéro entre deux essais rend la scène : vision des jetons et de la scène, zoom et position de la vue.
import type { Page } from '@playwright/test';
import { TEST_MODULE_ID } from './demo';
import { expect, test } from './fixtures';

const scene = (page: Page) =>
  page.evaluate(() => {
    const { canvas } = globalThis as any;
    const { pivot, scale } = canvas.stage;
    return {
      tokenVision: canvas.scene.tokenVision as boolean,
      sight: canvas.scene.tokens.map((t: any) => t.sight.range as number),
      view: [pivot.x, pivot.y, scale.x].map((value: number) => Math.round(value * 100) / 100),
    };
  });

test('la remise à zéro rend la vision et la vue', async ({ gm }) => {
  const start = await scene(gm);
  await gm.evaluate(async () => {
    const { canvas } = globalThis as any;
    await canvas.scene.update({ tokenVision: true });
    await canvas.scene.tokens.contents[0].update({ 'sight.range': 30 });
    canvas.pan({ x: 100, y: 100, scale: 1.5 });
  });
  expect(await scene(gm)).not.toEqual(start);

  await gm.evaluate((id) => game.modules.get(id).api.remiseAZero(), TEST_MODULE_ID);
  await expect.poll(() => scene(gm)).toEqual(start);
});
