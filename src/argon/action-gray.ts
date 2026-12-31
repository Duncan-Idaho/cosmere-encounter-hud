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

interface ButtonHolder {
  buttons?: Iterable<unknown>;
  /** Les boutons du tiroir +N, que `buttons` n'a pas. */
  drawerButtons?: Iterable<unknown>;
}

/**
 * Les boutons des panneaux, tiroirs +N compris, et ceux qu'Argon tient. Le relevé d'Argon ne suffit pas : son accesseur
 * `itemButtons`, qu'il lit lui-même en 5 et 6, en oublie pour de bon les boutons hors de la page (rangés derrière +N, ou
 * d'un redessin en cours).
 */
export function itemButtons(
  argon:
    | { _itemButtons?: Iterable<unknown>; components?: { main?: Iterable<ButtonHolder> } }
    | undefined,
): unknown[] {
  const all = new Set(argon?._itemButtons ?? []);
  for (const panel of argon?.components?.main ?? []) {
    for (const button of panel.buttons ?? []) all.add(button);
    for (const button of panel.drawerButtons ?? []) all.add(button);
  }
  return [...all];
}

/** Redonne leur aspect aux boutons d'action et de frappe, ceux du tiroir +N compris, sans redessin. */
export function refreshActionGray(buttons: Iterable<unknown>): void {
  for (const button of buttons) (button as { applyGrayed?(): void }).applyGrayed?.();
}
