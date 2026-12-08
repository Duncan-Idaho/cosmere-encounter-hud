// Gestes sur le HUD, communs aux essais des actions.
import type { Locator, Page } from '@playwright/test';
import { DEMO } from './demo';

export async function openHud(page: Page, actorName = DEMO.character): Promise<Locator> {
  await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), actorName);
  const hud = page.locator('.extended-combat-hud');
  await hud.locator('.actions-container').first().waitFor();
  return hud;
}

/** La barre d'actions : le panneau d'un titre donné (libellé traduit, monde en anglais). */
export function panel(hud: Locator, title: string): Locator {
  return hud.locator(`.actions-container[data-title="${title}"]`);
}

/** Les identifiants (`system.id`) des actions de l'acteur, triés. */
export function actionIds(page: Page, actorName: string): Promise<string[]> {
  return page.evaluate(
    (name) =>
      game.actors
        .getName(name)
        .actions.filter((a: any) => !a.isStrikeAction)
        .map((a: any) => a.system.id as string)
        .sort(),
    actorName,
  );
}
