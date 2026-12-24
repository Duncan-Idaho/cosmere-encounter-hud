// Gestes sur le HUD, communs aux essais des actions.
import { expect, type Locator, type Page } from '@playwright/test';
import { DEMO } from './demo';
import { attendreRepos } from './kit/foundry.mjs';

/** Un témoin sur l'ancien HUD : `bind` rend sans attendre le nouveau, qu'il ne faut pas confondre avec lui. */
const markOld = (page: Page) =>
  page.evaluate(() => {
    const old = ui.ARGON.element?.querySelector('.portrait-hud');
    if (old) old.dataset.cehOld = '1';
  });

/**
 * Montre l'acteur ou le jeton, ou redessine le HUD s'il y est déjà : `bind` d'Argon 5 et 6 ne fait alors rien, celui
 * d'Argon 4 redessine.
 */
const show = (page: Page, name: string, byToken: boolean) =>
  page.evaluate(
    async ({ name, byToken }) => {
      let target = game.actors.getName(name);
      if (byToken) {
        target = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
        target.control({ releaseOthers: true });
      }
      const { _actor: actor, _token: token, rendered } = ui.ARGON;
      await ui.ARGON.bind(target);
      if (game.release.generation < 14 || !rendered) return;
      if (ui.ARGON._actor === actor && ui.ARGON._token === token) await ui.ARGON.refresh();
    },
    { name, byToken },
  );

export async function openHud(page: Page, actorName = DEMO.character): Promise<Locator> {
  await markOld(page);
  await show(page, actorName, false);
  await expect(page.locator('[data-ceh-old]')).toHaveCount(0);
  const hud = page.locator('.extended-combat-hud');
  await expect(hud.locator('.player-name')).toHaveText(actorName);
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
 * Attend un HUD posé : barre rangée, plus rien ne bouge. Argon rend sans signaler la fin, coupe ses transitions pendant
 * 500 ms à chaque placement (il les rétablit dans le style), et la barre se range 50 ms après le dernier changement :
 * on lit ces états, puis des images de suite sans changement.
 */
export async function settled(page: Page): Promise<void> {
  const done = await page.evaluate(async () => {
    const PARTS =
      '.action-hud > *, .cosmere-column, .cosmere-more, .action-element, .portrait-hud, .cosmere-movement, .player-button';
    const moving = (element: Element | null) =>
      !!element
        ?.getAnimations({ subtree: true })
        .some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
    const limit = performance.now() + 10_000;
    let previous = '';
    let since = performance.now();
    while (performance.now() < limit) {
      const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      const hud = document.querySelector<HTMLElement>('.extended-combat-hud');
      const bar = hud?.querySelector<HTMLElement>('.action-hud');
      const shape = [hud, ...(hud?.querySelectorAll(PARTS) ?? [])]
        .map((element) => {
          const { x, y, width, height } = element?.getBoundingClientRect() ?? new DOMRect();
          return [x, y, width, height].join();
        })
        .join(';');
      const calm =
        !!bar &&
        hud!.style.transition !== 'none' &&
        (!bar.querySelector('.cosmere-cost-panel') || 'cehFitted' in bar.dataset) &&
        ![hud!, document.querySelector('#sidebar')].some(moving) &&
        shape === previous;
      previous = shape;
      if (!calm) since = now;
      else if (now - since >= 150) return true;
    }
    return false;
  });
  expect(done, 'HUD posé').toBe(true);
}

/** Attend la fin du fondu d'apparition d'une infobulle affichée. */
export async function faded(tooltip: Locator): Promise<void> {
  await expect
    .poll(() =>
      tooltip.evaluate((element) => {
        const host = element.closest('#tooltip') ?? element;
        const moving = host
          .getAnimations({ subtree: true })
          .some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
        return !moving && getComputedStyle(host).opacity === '1';
      }),
    )
    .toBe(true);
}

/** Les noms des actions d'un panneau de coût, ceux du +N compris. */
export async function actionNames(hud: Locator, title: string): Promise<string[]> {
  await settled(hud.page());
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
  await markOld(page);
  await show(page, actorName, true);
  await expect(page.locator('[data-ceh-old]')).toHaveCount(0);
  const column = page.locator('.cosmere-movement');
  await column.waitFor();
  return column;
}

/**
 * Attend la fin du déplacement d'un jeton : son animation, et ce qu'Advanced Encounters et le module écrivent ensuite.
 * Un geste fait avant (autre déplacement, Ctrl+Z) partirait d'une position intermédiaire.
 */
export async function landed(page: Page, tokenName = DEMO.character): Promise<void> {
  expect(await attendreRepos(page)).toBe(true);
  await page.waitForFunction((name) => {
    const token = game.scenes.active.tokens.getName(name)?.object;
    return !token?.movementAnimationPromise && !token?.animationContexts.size;
  }, tokenName);
  expect(await attendreRepos(page)).toBe(true);
}

/** « restantes/total » des glyphes d'une ligne de la colonne ; « 0/0 » si elle n'en a pas. */
export async function glyphs(page: Page, kind: 'action' | 'reaction', group = 'base') {
  const row = page.locator(`.cosmere-movement .cosmere-action-row[data-group="${group}"]`);
  const all = await row.locator(`.cosmere-glyph-${kind}`).count();
  const used = await row.locator(`.cosmere-glyph-${kind}.cosmere-glyph-used`).count();
  return `${all - used}/${all}`;
}
