/**
 * Le rangement de la barre d'actions (#26, #27), sans DOM : ce qui tient avant la saisie de
 * conversation ou la barre latérale, et ce qui passe derrière un bouton +N.
 * Largeurs en pixels du HUD, avant l'échelle d'Argon.
 */
import type { ActionCost } from '../actions/cost';

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Boutons carrés : le petit, et le grand, 2,5 fois plus grand de chaque côté. Une colonne de petits
 * boutons en empile deux ; un grand bouton occupe sa colonne.
 */
export const SMALL_SIZE = 100;
export const LARGE_SIZE = SMALL_SIZE * 2.5;
/** Les marges d'un panneau (celles d'Argon). */
export const PANEL_PADDING = 16;

/** L'ordre dans lequel les panneaux reçoivent une colonne de plus. */
const PRIORITY: readonly ActionCost[] = ['act1', 'act2', 'reaction', 'free', 'special', 'act3'];

export interface PanelCount {
  cost: ActionCost;
  count: number;
}

export interface PanelPlan {
  columns: number;
  /** Petits boutons : deux par colonne ; grands : un. */
  perColumn: 1 | 2;
  size: 'small' | 'large';
  /** Actions en boutons directs. */
  shown: number;
  /** Actions derrière le bouton +N, qui occupe alors la dernière place. */
  hidden: number;
}

/**
 * Seules les actions à 3 actions passent en grands boutons, dès qu'elles sont deux et que la
 * place donne deux colonnes au moins : un panneau d'une seule action, ou à l'étroit, garde de petits
 * boutons.
 */
const isLarge = ({ cost, count }: PanelCount, columns: number) =>
  cost === 'act3' && count >= 2 && columns >= 2;

const needed = ({ cost, count }: PanelCount) =>
  isLarge({ cost, count }, 2) ? count : Math.ceil(count / 2);

export function panelPlan(cost: ActionCost, count: number, columns: number): PanelPlan {
  const panel = { cost, count };
  const large = isLarge(panel, columns);
  const size = large ? 1 : 2;
  const given = Math.max(1, Math.min(columns, large ? count : Math.ceil(count / 2)));
  const shown = count <= given * size ? count : given * size - 1;
  return {
    columns: given,
    perColumn: size,
    size: large ? 'large' : 'small',
    shown,
    hidden: count - shown,
  };
}

/** La largeur d'un panneau de coût qui a `columns` colonnes. */
function panelWidth(panel: PanelCount, columns: number): number {
  return PANEL_PADDING + columns * (isLarge(panel, columns) ? LARGE_SIZE : SMALL_SIZE);
}

export function panelsWidth(panels: readonly PanelCount[], columns: readonly number[]): number {
  return panels.reduce((width, panel, index) => width + panelWidth(panel, columns[index]!), 0);
}

/** Le panneau de frappe : de petits boutons, deux par colonne ; rien sans frappe. */
export function strikesWidth(count: number): number {
  return count ? PANEL_PADDING + Math.ceil(count / 2) * SMALL_SIZE : 0;
}

/**
 * Les colonnes de chaque panneau dans `room` pixels : une chacun, quoi qu'il arrive, puis une de
 * plus à chaque panneau incomplet, tour à tour, tant que la place le permet.
 */
export function allocateColumns(panels: readonly PanelCount[], room: number): number[] {
  const columns = panels.map(() => 1);
  let rest = room - panelsWidth(panels, columns);
  const order = panels
    .map((panel, index) => ({ panel, index }))
    .sort((a, b) => PRIORITY.indexOf(a.panel.cost) - PRIORITY.indexOf(b.panel.cost));
  for (let more = true; more;) {
    more = false;
    for (const { panel, index } of order) {
      const current = columns[index]!;
      if (current >= needed(panel)) continue;
      const extra = panelWidth(panel, current + 1) - panelWidth(panel, current);
      if (rest < extra) continue;
      columns[index]!++;
      rest -= extra;
      more = true;
    }
  }
  return columns;
}

/**
 * Jusqu'où la barre peut s'étendre : le bord gauche de l'obstacle le plus proche, parmi ceux qui
 * croisent sa bande verticale et commencent après son début. Un élément sans surface ne compte pas.
 */
export function barLimit(
  band: { top: number; bottom: number },
  start: number,
  obstacles: Record<string, Rect | null>,
  viewportWidth: number,
): { limit: number; by: string } {
  let best = { limit: viewportWidth, by: 'viewport' };
  for (const [name, r] of Object.entries(obstacles)) {
    if (!r || r.right <= r.left || r.bottom <= r.top) continue;
    if (r.bottom <= band.top || r.top >= band.bottom) continue;
    if (r.left <= start) continue;
    if (r.left < best.limit) best = { limit: r.left, by: name };
  }
  return best;
}
