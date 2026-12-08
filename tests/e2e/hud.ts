// Gestes sur le HUD, communs aux essais des actions.
import { expect, type Locator, type Page } from '@playwright/test';
import { DEMO } from './demo';

export async function openHud(page: Page, actorName = DEMO.character): Promise<Locator> {
  await page.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), actorName);
  const hud = page.locator('.extended-combat-hud');
  // Le panneau de tour, en tête, est masqué hors combat.
  await hud.locator('.actions-container:not(.hidden)').first().waitFor();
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

/**
 * Attend une barre rangée qui ne bouge plus : à la fin de son rendu, Argon retire la marge du portrait,
 * et la place gagnée peut faire disparaître un +N.
 */
export async function fitted(hud: Locator): Promise<void> {
  const bar = hud.locator('.action-hud[data-ceh-fitted]');
  await bar.waitFor({ state: 'attached' });
  const columns = () =>
    bar.evaluate((element) =>
      [...element.children]
        .map((panel) => panel.querySelectorAll('.cosmere-column, .cosmere-more').length)
        .join(),
    );
  let previous = '';
  await expect
    .poll(
      async () => {
        const seen = previous;
        previous = await columns();
        return previous === seen;
      },
      { intervals: [700] },
    )
    .toBe(true);
}

/** Les noms des actions d'un panneau de coût, ceux du +N compris. */
export async function actionNames(hud: Locator, title: string): Promise<string[]> {
  await fitted(hud);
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

/** Ouvre le HUD sur le jeton (session avec canvas) : Argon ne crée la colonne de gauche qu'avec lui. */
export async function openTokenHud(page: Page, actorName = DEMO.character): Promise<Locator> {
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await ui.ARGON.bind(token);
  }, actorName);
  const column = page.locator('.cosmere-movement');
  await column.waitFor();
  return column;
}

/** « restantes/total » des glyphes d'une ligne de la colonne ; « 0/0 » si elle n'en a pas. */
export async function glyphs(page: Page, kind: 'action' | 'reaction', group = 'base') {
  const row = page.locator(`.cosmere-movement .cosmere-action-row[data-group="${group}"]`);
  const all = await row.locator(`.cosmere-glyph-${kind}`).count();
  const used = await row.locator(`.cosmere-glyph-${kind}.cosmere-glyph-used`).count();
  return `${all - used}/${all}`;
}
