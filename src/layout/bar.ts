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

/** Colonne de deux petits boutons, bouton plein, marges d'un panneau (celles d'Argon). */
export const SMALL_WIDTH = 105;
export const FULL_WIDTH = 175;
export const PANEL_PADDING = 16;

/** L'ordre dans lequel les panneaux reçoivent une colonne de plus. */
const PRIORITY: readonly ActionCost[] = ['act1', 'act2', 'reaction', 'free', 'special', 'act3'];

export interface PanelCount {
  cost: ActionCost;
  count: number;
}

export interface PanelPlan {
  columns: number;
  /** Les actions à 3 actions sont des boutons pleins, un par colonne. */
  perColumn: 1 | 2;
  /** Actions en boutons directs. */
  shown: number;
  /** Actions derrière le bouton +N, qui occupe alors la dernière place. */
  hidden: number;
}

const perColumn = (cost: ActionCost) => (cost === 'act3' ? 1 : 2);
const columnWidth = (cost: ActionCost) => (cost === 'act3' ? FULL_WIDTH : SMALL_WIDTH);
const needed = ({ cost, count }: PanelCount) => Math.ceil(count / perColumn(cost));

export function panelPlan(cost: ActionCost, count: number, columns: number): PanelPlan {
  const size = perColumn(cost);
  const given = Math.max(1, Math.min(columns, needed({ cost, count })));
  const shown = count <= given * size ? count : given * size - 1;
  return { columns: given, perColumn: size, shown, hidden: count - shown };
}

export function panelsWidth(panels: readonly PanelCount[], columns: readonly number[]): number {
  return panels.reduce(
    (width, { cost }, index) => width + PANEL_PADDING + columns[index]! * columnWidth(cost),
    0,
  );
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
      const width = columnWidth(panel.cost);
      if (columns[index]! >= needed(panel) || rest < width) continue;
      columns[index]!++;
      rest -= width;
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
