import { actionButtonState, mayForce, type ButtonState } from '../combat/turn';
import { refusalOf } from '../conditions/states';
import { MODULE_ID } from '../constants';
import { turnRights } from '../settings';
import type { ArgonComponent, ArgonTooltipData } from '../types/argon';
import { currentTurn } from './turn-panel';

export interface ActionGray extends ButtonState {
  /** Pourquoi le bouton est grisé : la première raison, traduite, en texte brut. */
  reason?: string;
}

/** Grisé selon le tour, les actions restantes et les états ; le clic suit le réglage « forcer ». */
export function actionGray(
  component: ArgonComponent,
  cost: string,
  item: object | null | undefined,
): ActionGray {
  const turn = currentTurn(component);
  const rights = turnRights();
  const refusal = refusalOf(turn?.combatant.actor ?? component.actor, item);
  const state = actionButtonState(cost, turn?.combat, turn?.combatant, rights, {
    item,
    forbidden: !!refusal,
  });
  // Ce que l'action exige vaut aussi hors combat ; un état interdit seulement en combat, comme avant.
  if (refusal?.kind === 'requirement' && !state.grayed) {
    return { grayed: true, usable: mayForce(rights), reason: refusal.label };
  }
  if (!state.grayed) return state;
  // Ce que dit le socle d'abord ; sinon le tour ou les actions, que compte le HUD.
  const reason =
    refusal?.label ||
    (state.short && game.i18n!.localize(`${MODULE_ID}.unavailable.${state.short}`));
  return { ...state, ...(reason ? { reason } : {}) };
}

/**
 * Met la raison en tête de la description de l'infobulle : les détails d'Argon viennent après elle, en colonnes étroites.
 * Argon n'échappe rien.
 */
export function explainGray(data: ArgonTooltipData, { grayed, reason }: ActionGray): void {
  if (!grayed || !reason) return;
  const notice = `<p class="ceh-unavailable">${foundry.utils.escapeHTML(reason)}</p>`;
  data.description = notice + (data.description ?? '');
}

/** Un clic refusé dit pourquoi ; un clic forcé laisse avertir les modules qui appliquent la règle. */
export function warnGrayed({ reason }: ActionGray): void {
  if (!reason) return;
  (ui as unknown as { notifications: { warn(message: string): void } }).notifications.warn(reason);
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
