// Les noms écrits sur les boutons du HUD, tels qu'ils s'affichent : mots coupés, texte hors du bouton (#173).
import { expect, type Page } from '@playwright/test';

export interface ShownTitle {
  /** Le panneau, ou le tiroir +N. */
  group: string;
  /** Le nom complet de l'action ou de l'arme. */
  full: string;
  shown: string;
  /** Taille du texte, avant l'échelle d'Argon. */
  size: number;
  /** Mots écrits sur plus d'une ligne. */
  broken: string[];
  /** Mots qui sortent, même en partie, du bandeau ou du bouton. */
  clipped: string[];
}

/** Écrans de recette de l'issue. */
export const SCREENS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

/** Boutons d'action et de frappe, tiroirs +N compris : un tiroir fermé est mis en page hors de l'écran. */
export function shownTitles(page: Page): Promise<ShownTitle[]> {
  return page.evaluate(() => {
    const buttons: any[] = [];
    for (const panel of ui.ARGON.components.main) {
      buttons.push(...(panel.buttons ?? []), ...(panel.drawerButtons ?? []));
    }
    return [...new Set(buttons)].flatMap((button) => {
      const element = button.element as HTMLElement;
      const title = element.querySelector<HTMLElement>(
        '.action-element-title, .feature-element-title',
      );
      const text = title?.firstChild;
      if (!title || !text || !button.item || !element.isConnected) return [];
      const inside = [element, title].map((e) => e.getBoundingClientRect());
      const broken: string[] = [];
      const clipped: string[] = [];
      for (const { 0: word, index } of text.textContent!.matchAll(/[^\s/-]+[/-]*/g)) {
        const range = document.createRange();
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        const rects = [...range.getClientRects()].filter((r) => r.width);
        if (new Set(rects.map((r) => Math.round(r.top))).size > 1) broken.push(word);
        const out = rects.some((r) =>
          inside.some(
            (box) =>
              r.left < box.left - 1 ||
              r.right > box.right + 1 ||
              // Les lignes sont plus hautes que les lettres.
              (r.top + r.bottom) / 2 < box.top ||
              (r.top + r.bottom) / 2 > box.bottom,
          ),
        );
        if (out || !rects.length) clipped.push(word);
      }
      const panel = element.closest<HTMLElement>('.actions-container');
      return [
        {
          group: panel?.dataset.title ?? '+N',
          full: button.item.name.trim(),
          shown: title.textContent!.trim(),
          size: parseFloat(getComputedStyle(title).fontSize),
          broken,
          clipped,
        },
      ];
    });
  });
}

/** Aucun mot coupé, aucun nom tronqué, et deux noms différents ne se lisent pas de la même façon. */
export async function expectReadable(page: Page): Promise<ShownTitle[]> {
  const titles = await shownTitles(page);
  expect(titles.length).toBeGreaterThan(5);
  expect(titles.filter((title) => title.broken.length || title.clipped.length)).toEqual([]);
  expect(Math.min(...titles.map((title) => title.size))).toBeGreaterThanOrEqual(12);
  const read = new Map<string, string>();
  for (const { full, shown } of titles) {
    const key = shown.toLowerCase();
    expect(read.get(key) ?? full, `« ${shown} » se lit deux fois`).toBe(full);
    read.set(key, full);
  }
  return titles;
}
