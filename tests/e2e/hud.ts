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

/** Le bouton d'une action : dans la barre, ou dans le tiroir +N ouvert. */
export function actionButton(hud: Locator, name: string): Locator {
  return hud
    .locator('.cosmere-cost-panel .item-button, .features-container.show .feature-element')
    .filter({ hasText: name });
}

/** Le très petit bouton du pack d'actions, à côté de la valise. */
export function packButton(hud: Locator): Locator {
  return hud.locator('.player-button:has(.ceh-pack-icon)');
}

/** Les noms des actions d'un panneau de coût, ceux du +N compris. */
export async function actionNames(hud: Locator, title: string): Promise<string[]> {
  const direct = panel(hud, title);
  const names = await direct.locator('.item-button .action-element-title').allTextContents();
  const more = direct.locator('.cosmere-more');
  if (await more.count()) {
    await more.click();
    const open = hud.locator('.features-container.show .feature-element-title');
    await open.first().waitFor();
    names.push(...(await open.allTextContents()));
    await more.click();
  }
  return names.map((name) => name.trim()).sort();
}
