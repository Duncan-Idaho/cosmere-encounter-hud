/**
 * « Se relever » d'Advanced Encounters (fork) : le HUD appelle la commande de son suivi des combats, qui n'a pas d'API.
 * L'effet (état retiré, action gratuite notée, vitesse réduite) reste donc entièrement le sien.
 */
import { ENCOUNTERS_ID } from '../constants';
import type { CosmereCombat, CosmereCombatant } from '../types/cosmere';

type Handler = (this: { viewed: CosmereCombat }, event: object, target: object) => unknown;

/** La commande du suivi ; absente sans le module, ou avec sa version d'amont. */
function standUpHandler(): Handler | null {
  if (!game.modules?.get(ENCOUNTERS_ID)?.active) return null;
  const { combat: tracker } = ui as unknown as {
    combat?: { options?: { actions?: Record<string, unknown> } };
  };
  const action = tracker?.options?.actions?.standUp;
  return typeof action === 'function' ? (action as Handler) : null;
}

export const standUpAvailable = (): boolean => !!standUpHandler();

/** Quand montrer la commande, comme l'icône du suivi : Prone, sans un état qui interdit tout déplacement. */
export function canStandUp(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  const statuses = combatant.actor?.statuses;
  return (
    combat.started &&
    combatant.isOwner &&
    !!statuses?.has('prone') &&
    !['restrained', 'immobilized', 'unconscious'].some((id) => statuses.has(id))
  );
}

/** Comme un clic sur l'icône de la ligne du combattant : la commande n'en lit que l'identifiant. */
export async function standUp(combat: CosmereCombat, combatant: CosmereCombatant): Promise<void> {
  const target = { closest: () => ({ dataset: { combatantId: combatant.id } }) };
  const event = { target, preventDefault() {}, stopPropagation() {} };
  await standUpHandler()?.call({ viewed: combat }, event, target);
}
