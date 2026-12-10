/**
 * Le parcours du tour (F31), sans effet de bord : ce que le flag du module retient sur le combattant,
 * tiré de l'historique de déplacement du jeton. Un tableau : Foundry fusionnerait les clés d'un objet,
 * et un retrait ne s'enregistrerait pas.
 */
import type { BudgetState } from './budget';

export interface TravelStep {
  /** Identifiant du déplacement dans l'historique. */
  id: string;
  /** Action de déplacement du jeton : `walk`, `fly`… */
  mode: string;
  /** Coût, dans l'unité de la scène. */
  distance: number;
  /** Seulement si ce déplacement a ouvert du budget en consommant une action : l'état d'avant. */
  before?: BudgetState;
}

/** Un point de `TokenDocument#movementHistory`. */
export interface HistoryWaypoint {
  movementId: string;
  action: string;
  cost: number | null;
}

export function readTravel(flag: unknown): TravelStep[] {
  if (!Array.isArray(flag)) return [];
  return (flag as (Partial<TravelStep> | null)[]).filter(
    (step): step is TravelStep =>
      typeof step?.id === 'string' &&
      typeof step.mode === 'string' &&
      typeof step.distance === 'number',
  );
}

/** Le parcours avec le déplacement `movementId`, relu dans l'historique. */
export function recordTravel(
  travel: TravelStep[],
  history: readonly HistoryWaypoint[],
  movementId: string,
  before?: BudgetState,
): TravelStep[] {
  const byMode = new Map<string, number>();
  for (const { movementId: id, action, cost } of history) {
    if (id !== movementId || cost === null || !Number.isFinite(cost) || cost <= 0) continue;
    byMode.set(action, (byMode.get(action) ?? 0) + cost);
  }
  return [
    ...travel.filter((step) => step.id !== movementId),
    ...[...byMode].map(([mode, distance]) => ({
      id: movementId,
      mode,
      distance,
      ...(before ? { before } : {}),
    })),
  ];
}

/** Au retour arrière : seuls restent les déplacements encore dans l'historique. */
export function pruneTravel(
  travel: TravelStep[],
  history: readonly HistoryWaypoint[],
): TravelStep[] {
  const kept = new Set(history.map((waypoint) => waypoint.movementId));
  return travel.filter((step) => kept.has(step.id));
}

export function travelByMode(travel: TravelStep[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const { mode, distance } of travel) totals[mode] = (totals[mode] ?? 0) + distance;
  return totals;
}
