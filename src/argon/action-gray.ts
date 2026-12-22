import { actionButtonState, type ButtonState } from '../combat/turn';
import { forbiddenByStatus } from '../conditions/forbidden';
import { conditionsApply, turnRights } from '../settings';
import type { ArgonComponent } from '../types/argon';
import { currentTurn } from './turn-panel';

/** Grisé selon le tour, les actions restantes et les états ; le clic suit le réglage « forcer ». */
export function actionGray(
  component: ArgonComponent,
  cost: string,
  id: string | undefined,
): ButtonState {
  const turn = currentTurn(component);
  return actionButtonState(
    cost,
    turn?.combat,
    turn?.combatant,
    turnRights(),
    conditionsApply() && forbiddenByStatus(turn?.combatant.actor?.statuses, id),
  );
}

/** Redonne leur aspect aux boutons d'action et de frappe, ceux du tiroir +N compris, sans redessin. */
export function refreshActionGray(buttons: Iterable<unknown>): void {
  for (const button of buttons) (button as { applyGrayed?(): void }).applyGrayed?.();
}
