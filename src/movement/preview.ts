/**
 * La prévisualisation d'un glissement de jeton, sans effet de bord : la distance du trajet en cours
 * (`Token#_plannedMovement` de Foundry), par mode de déplacement, avec les coûts de Foundry (terrain,
 * diagonales) : ceux que l'historique retiendra au dépôt.
 */
export interface PlannedWaypoint {
  action?: string | undefined;
  cost?: number | null;
}

export interface PlannedMovement {
  /** Le trajet atteignable, origine comprise (coût nul). */
  foundPath?: readonly PlannedWaypoint[];
}

export function previewDistances(
  planned: PlannedMovement | undefined | null,
  fallbackAction: string,
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const { action, cost } of planned?.foundPath?.slice(1) ?? []) {
    if (typeof cost !== 'number' || !Number.isFinite(cost) || cost <= 0) continue;
    const mode = action ?? fallbackAction;
    totals[mode] = (totals[mode] ?? 0) + cost;
  }
  return totals;
}
