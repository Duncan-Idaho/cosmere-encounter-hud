/**
 * Le budget de déplacement d'Advanced Encounters (`remainingMovementFromLastAction`) et les actions
 * qu'il a pu ouvrir. Advanced Encounters le diminue à chaque déplacement du tour, ouvre une action
 * « Se déplacer » quand il ne suffit pas, et ne rend rien quand Foundry annule le déplacement : ce
 * fichier calcule ce qu'il faut rendre. Sans effet de bord.
 */
import type { TravelStep } from './travel';

export type Budget = Record<string, number>;

/** Ce qu'un déplacement peut avoir changé chez le combattant : budget et actions utilisées. */
export interface BudgetState {
  budget: Budget;
  actionsUsed?: unknown;
  actionsAvailableGroups?: unknown;
}

/** Combien de temps un déplacement suit l'ouverture de budget qui l'a rendu possible. */
export const OPENING_WINDOW = 1500;

export function cloneState(state: BudgetState): BudgetState {
  return JSON.parse(JSON.stringify(state)) as BudgetState;
}

/** Vrai si le budget a augmenté dans au moins un mode : Advanced Encounters a ouvert du déplacement. */
export function budgetGrew(before: Budget, after: Budget): boolean {
  return Object.keys(after).some((mode) => (after[mode] ?? 0) > (before[mode] ?? 0));
}

/**
 * L'état à rétablir quand les déplacements `removed` (du plus ancien au plus récent) sont annulés :
 * leur coût est rendu dans leur mode ; un déplacement qui avait ouvert le budget en consommant une
 * action remet le budget et les actions d'avant. `null` s'il n'y a rien à rendre.
 */
export function restoreAfterUndo(current: BudgetState, removed: TravelStep[]): BudgetState | null {
  if (removed.length === 0) return null;
  const state = cloneState(current);
  for (const step of [...removed].reverse()) {
    if (step.before) {
      const before = cloneState(step.before);
      state.budget = before.budget;
      state.actionsUsed = before.actionsUsed;
      state.actionsAvailableGroups = before.actionsAvailableGroups;
    } else {
      state.budget[step.mode] = (state.budget[step.mode] ?? 0) + step.distance;
    }
  }
  return state;
}
