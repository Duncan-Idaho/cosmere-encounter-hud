// Calculs de l'étude de mise en page (#26), sans Foundry : les mesures viennent de layout.spec.ts.

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Jusqu'où la barre peut s'étendre sans recouvrir un autre élément : le bord gauche de l'obstacle
 * le plus proche, parmi ceux qui croisent la bande verticale de la barre et commencent après son
 * début. Un élément masqué (sans surface) ne compte pas.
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

/**
 * Colonnes de deux petits boutons qui tiennent dans `available` pixels affichés, répartis en
 * `panels` panneaux. `unit` est en pixels CSS (avant l'échelle d'Argon).
 */
export function capacity(
  available: number,
  panels: number,
  unit: { column: number; panel: number },
  scale: number,
): { columns: number; icons: number } {
  const css = available / scale - panels * unit.panel;
  const columns = Math.max(0, Math.floor(css / unit.column));
  return { columns, icons: columns * 2 };
}

/** Ce que layout.spec.ts mesure dans la page pour un acteur (pixels affichés, sauf `unit`, `fixed`). */
export interface Measure {
  scale: number;
  band: { top: number; bottom: number };
  /** Bord gauche de la barre des panneaux (après portrait et déplacement). */
  start: number;
  /** Bord droit du dernier panneau de la barre actuelle. */
  end: number;
  /** Toujours là : saisie de conversation, barre latérale, barre de macros ou joueurs s'ils restent. */
  obstacles: Record<string, Rect | null>;
  /** Passagers : les messages qui surgissent dans la colonne des notifications. */
  transient: Record<string, Rect | null>;
  /** Largeurs CSS (avant échelle) : colonne de deux petits boutons, marges d'un panneau. */
  unit: { column: number; panel: number; fullButton: number };
  /** Largeurs CSS des panneaux qui restent en boutons pleins. */
  fixed: { turn: number; strikes: number; macro: number };
  /** Nombre d'actions par coût (act1, act2, act3, free, reaction, special). */
  counts: Record<string, number>;
}

const columnsOf = (n = 0) => Math.ceil(n / 2);

/** Le bilan d'une mesure : place, colonnes qui tiennent, colonnes voulues. */
export function summarize(m: Measure, viewportWidth: number) {
  const hard = barLimit(m.band, m.start, m.obstacles, viewportWidth);
  const soft = barLimit(m.band, m.start, { ...m.obstacles, ...m.transient }, viewportWidth);
  const available = hard.limit - m.start;
  const fixed = (m.fixed.turn + m.fixed.strikes + m.fixed.macro) * m.scale;
  const costs = Object.keys(m.counts).filter((c) => m.counts[c]! > 0);
  const columns = (width: number, panels: number) =>
    capacity(width, panels, m.unit, m.scale).columns;
  return {
    smallButton: Math.round(m.unit.column * m.scale),
    limit: hard,
    limitWithNotifications: soft,
    available: Math.round(available),
    currentOverlaps: m.end > hard.limit + 0.5,
    /** Barre vide : un seul panneau de petits boutons. */
    columnsEmptyBar: columns(available, 1),
    /** Après le tour, les frappes et les macros, un panneau par coût présent. */
    columnsForActions: columns(available - fixed, costs.length),
    /** Panneaux d'une colonne qui tiennent après tour, frappes et macros. */
    maxPanels: Math.max(
      0,
      Math.floor((available - fixed) / ((m.unit.column + m.unit.panel) * m.scale)),
    ),
    neededAct12: columnsOf(m.counts.act1) + columnsOf(m.counts.act2),
    neededAll: costs.reduce((sum, c) => sum + columnsOf(m.counts[c]), 0),
  };
}
