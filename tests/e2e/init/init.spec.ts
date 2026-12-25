// Le module s'initialise sans le module d'essai du banc : celui du socle a masqué une panne au démarrage (les essais
// étaient verts, le module ne marchait pas dans un vrai Foundry).
import { expect, test } from '@playwright/test';
import { DEMO, MODULE_ID, TEST_MODULE_ID } from '../demo';
import { connecter, quitter } from '../kit/foundry.mjs';

for (const [role, user] of [
  ['MJ', DEMO.gm],
  ['joueur', DEMO.player],
] as const) {
  test(`démarre sans le module d'essai et ouvre le HUD (${role})`, async ({ browser }) => {
    const session = await connecter(browser, process.env.FOUNDRY_BANCS_INSTANCE!, user, {
      canvas: true,
    });
    const { page } = session;
    try {
      const state = await page.evaluate(
        ([id, tests]) => ({
          active: game.modules.get(id!)?.active as boolean,
          testModule: !!game.modules.get(tests!)?.active,
        }),
        [MODULE_ID, TEST_MODULE_ID],
      );
      expect(state).toEqual({ active: true, testModule: false });

      await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.character);
      const hud = page.locator('.extended-combat-hud');
      await expect(hud).toContainText(DEMO.character);
      // Argon a bien nos classes, et les actions du socle sont dans la barre.
      await expect(hud.locator('.cosmere-cost-free')).toBeVisible();
      await expect(hud.locator('.action-element').filter({ hasText: 'Stand Up' })).toHaveCount(1);

      await expect(page.locator('#notifications .notification.error')).toHaveCount(0);
      expect(session.erreurs.filter((error) => error.includes(MODULE_ID))).toEqual([]);
    } finally {
      await quitter(session);
    }
  });
}
