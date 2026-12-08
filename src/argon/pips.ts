import { MODULE_ID } from '../constants';
import type { PipRow } from '../combat/turn';

export interface PipsView {
  speed: 'fast' | 'slow';
  rows: PipRow[];
}

function child(parent: HTMLElement, className: string, text?: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.appendChild(element);
  return element;
}

/** Remplace le bloc des pastilles, en tête du panneau ; `null` le retire. */
export function renderPips(panel: HTMLElement, view: PipsView | null): void {
  // Le gabarit d'Argon dessine une pastille même sans `maxActions` : la sienne est vidée.
  panel.querySelector('.actions-uses-container')?.replaceChildren();
  panel.querySelector('.cosmere-turn-pips')?.remove();
  if (!view) return;
  const localize = (name: string) => game.i18n!.localize(`${MODULE_ID}.${name}`);
  const block = document.createElement('div');
  block.className = 'cosmere-turn-pips ech-blur';
  child(block, 'cosmere-turn-speed', localize(`turn.${view.speed}`));
  for (const row of view.rows) {
    const line = child(block, 'cosmere-pip-row');
    line.dataset.kind = row.kind;
    line.dataset.group = row.name ?? 'base';
    // Un groupe supplémentaire porte son nom.
    child(line, 'cosmere-pip-label', row.name ?? localize(`pips.${row.kind}`));
    const pips = child(line, 'cosmere-pips');
    for (let index = 0; index < row.max; index++) {
      child(pips, index < row.remaining ? 'action-pip' : 'action-pip actions-used');
    }
  }
  panel.prepend(block);
}
