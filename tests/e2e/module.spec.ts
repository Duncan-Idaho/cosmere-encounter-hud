import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';

async function opensTheHud(page: Page): Promise<void> {
  expect(await page.evaluate((id) => game.modules.get(id)?.active, MODULE_ID)).toBe(true);

  await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
  const hud = page.locator('.extended-combat-hud');
  await expect(hud).toBeVisible();
  await expect(hud).toContainText(DEMO.character);

  // Aucune erreur permanente (Argon en affiche une quand il ne trouve pas son module de système).
  await expect(page.locator('#notifications .notification.error')).toHaveCount(0);
}

test('le module se charge et ouvre le HUD sur le personnage (MJ)', async ({ gm }) => {
  await opensTheHud(gm);
});

test('le module se charge et ouvre le HUD sur le personnage (joueur)', async ({ player }) => {
  await opensTheHud(player);
});
