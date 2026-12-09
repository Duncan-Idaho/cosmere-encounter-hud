import { hiddenOf, hide, restore, type HiddenActions } from '../actions/hidden';
import { MODULE_ID } from '../constants';
import type { ArgonButton } from '../types/argon';

export const HIDDEN_ACTIONS_SETTING = 'hiddenActions';

const read = (): HiddenActions =>
  (game.settings!.get(MODULE_ID, HIDDEN_ACTIONS_SETTING) ?? {}) as HiddenActions;

/** Les identifiants des actions que ce joueur a retirées de la barre de l'acteur. */
export const hiddenActionIds = (actor: { uuid: string }): string[] => hiddenOf(read(), actor.uuid);

/** Retire l'action de la barre ; le réglage redessine le HUD. */
export async function hideAction(
  actor: { uuid: string },
  item: { id?: string | null },
): Promise<void> {
  if (!item.id) return;
  await game.settings!.set(MODULE_ID, HIDDEN_ACTIONS_SETTING, hide(read(), actor.uuid, item.id));
}

/** Le bouton qui rétablit d'un coup les actions masquées ; `null` quand il n'y en a aucune. */
export function restoreButton(actor: { uuid: string }): ArgonButton | null {
  if (!hiddenActionIds(actor).length) return null;
  return {
    id: 'restore-actions',
    icon: 'fas fa-eye ceh-restore-icon',
    label: game.i18n!.localize(`${MODULE_ID}.actions.restore`),
    onClick: () =>
      void game.settings!.set(MODULE_ID, HIDDEN_ACTIONS_SETTING, restore(read(), actor.uuid)),
  };
}
