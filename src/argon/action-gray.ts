import { actionButtonState, mayForce, type ButtonState } from '../combat/turn';
import { refusalOf } from '../conditions/states';
import { turnRights } from '../settings';
import type { ArgonComponent } from '../types/argon';
import { currentTurn } from './turn-panel';

/** Grisé selon le tour, les actions restantes et les états ; le clic suit le réglage « forcer ». */
export function actionGray(
  component: ArgonComponent,
  cost: string,
  item: object | null | undefined,
): ButtonState {
  const turn = currentTurn(component);
  const rights = turnRights();
  const refusal = refusalOf(turn?.combatant.actor ?? component.actor, item);
  const state = actionButtonState(cost, turn?.combat, turn?.combatant, rights, {
    item,
    forbidden: !!refusal,
  });
  // Ce que l'action exige vaut aussi hors combat ; un état interdit seulement en combat, comme avant.
  return refusal === 'requirement' && !state.grayed
    ? { grayed: true, usable: mayForce(rights) }
    : state;
}

/**
 * Les boutons qu'Argon tient. Pas par son `itemButtons` : en 5 et 6, il oublie pour de bon les boutons qui ne sont pas
 * encore dans la page, donc tous ceux d'un redessin en cours.
 */
export function itemButtons(argon: { _itemButtons?: Iterable<unknown> } | undefined): unknown[] {
  return Array.from(argon?._itemButtons ?? []);
}

/** Redonne leur aspect aux boutons d'action et de frappe, ceux du tiroir +N compris, sans redessin. */
export function refreshActionGray(buttons: Iterable<unknown>): void {
  for (const button of buttons) (button as { applyGrayed?(): void }).applyGrayed?.();
}
