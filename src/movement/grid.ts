/**
 * La grille de déplacement (F30), sans effet de bord. Pour un mode : le parcouru puis le budget ouvert,
 * rangés en colonnes hautes d'une vitesse, suivis d'une colonne de potentiel par action restante.
 * Distances dans l'unité de la scène, cases de la distance d'une case de la grille.
 */
import { pipRows } from '../combat/turn';
import type { CosmereCombatant } from '../types/cosmere';

export type CellKind = 'traveled' | 'open' | 'potential' | 'preview' | 'empty';

export interface ModeGrid {
  /** Cases parcourues, ouvertes, potentielles. */
  traveled: number;
  open: number;
  potential: number;
  /** Cases que le glissement en cours consommerait. */
  preview: number;
  /** De gauche à droite, chaque colonne de bas en haut, toutes de même hauteur. */
  columns: CellKind[][];
}

export interface ModeGridInput {
  /** Vitesse du mode ; 0 : l'acteur ne le possède pas. */
  rate: number;
  traveled: number;
  open: number;
  /** Actions restantes. */
  actions: number;
  /** Distance d'une case. */
  unit: number;
  /** Distance du glissement en cours : prend le budget ouvert, puis les actions restantes. */
  preview?: number;
  /** Hauteur des colonnes d'un mode sans vitesse. */
  fallbackRate?: number;
}

/** Écarts de calcul des coûts (terrain, diagonales). */
const EPSILON = 1e-6;

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

export function buildModeGrid(input: ModeGridInput): ModeGrid {
  const unit = positive(input.unit) || 1;
  const rateCells = Math.floor(positive(input.rate) / unit + EPSILON);
  // Une case entamée est parcourue ; une case incomplète n'est pas offerte.
  const traveled = Math.ceil(positive(input.traveled) / unit - EPSILON) || 0; // jamais -0
  const open = Math.floor(positive(input.open) / unit + EPSILON);
  const wanted = Math.ceil(positive(input.preview ?? 0) / unit - EPSILON) || 0;
  const fromOpen = Math.min(open, wanted);
  const used: CellKind[] = [
    ...Array<CellKind>(traveled).fill('traveled'),
    ...Array<CellKind>(fromOpen).fill('preview'),
    ...Array<CellKind>(open - fromOpen).fill('open'),
  ];
  const height =
    rateCells || Math.floor(positive(input.fallbackRate ?? 0) / unit) || used.length || 1;

  const columns: CellKind[][] = [];
  for (let start = 0; start < used.length; start += height) {
    const column = used.slice(start, start + height);
    columns.push([...column, ...Array<CellKind>(height - column.length).fill('empty')]);
  }
  const actions = rateCells ? Math.floor(positive(input.actions)) : 0;
  for (let index = 0; index < actions; index++) {
    columns.push(Array<CellKind>(height).fill('potential'));
  }
  // Le reste du glissement entame les actions, case après case.
  let beyond = wanted - fromOpen;
  for (const column of columns) {
    for (let row = 0; row < column.length && beyond > 0; row++) {
      if (column[row] !== 'potential') continue;
      column[row] = 'preview';
      beyond--;
    }
  }
  return {
    traveled,
    open,
    potential: actions * rateCells,
    preview: wanted - Math.max(beyond, 0),
    columns,
  };
}

export type Distances = Record<string, number | undefined>;

/** Les modes à montrer : possédés, parcourus ou dotés d'un budget ; les vitesses d'abord. */
export function movementModes({
  rates,
  traveled = {},
  budget = {},
}: {
  rates: Distances;
  traveled?: Distances;
  budget?: Distances;
}): string[] {
  const modes = new Set([...Object.keys(rates), ...Object.keys(traveled), ...Object.keys(budget)]);
  return [...modes].filter(
    (mode) => positive(rates[mode]!) || positive(traveled[mode]!) || positive(budget[mode]!),
  );
}

/**
 * Actions restantes qui peuvent servir à se déplacer (flags d'Advanced Encounters). Un groupe réservé (à filtre :
 * Flamestance, Windstance…) n'en est pas.
 */
export function remainingActions(combatant: CosmereCombatant): number {
  return pipRows(combatant)
    .filter((row) => row.kind === 'action' && !row.reserved)
    .reduce((total, row) => total + positive(row.remaining), 0);
}
