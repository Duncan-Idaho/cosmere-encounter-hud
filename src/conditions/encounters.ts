/**
 * Ce que les états permettent, demandé à l'API du fork d'Advanced Encounters (1.3.1.19 ou plus) : actions interdites,
 * « Se relever », vitesse. Elle tient compte de son réglage « Conditions apply to combatant actions and movement ».
 * Le fork est exigé. Les appels restent gardés : un Advanced Encounters d'origine déjà actif (signalé au MJ, voir
 * `module-check.ts`), celui du banc V14 compris, ne doit pas provoquer d'erreur ; il n'interdit alors rien.
 */
import { ENCOUNTERS_ID } from '../constants';
import type { CosmereCombatant } from '../types/cosmere';

interface StatesApi {
  getForbiddingStatus(actor: object, item: object | null | undefined): string | null;
  canStandUp(combatant: CosmereCombatant): boolean;
  standUp(combatant: CosmereCombatant): Promise<boolean>;
  getSpeed(combatant: CosmereCombatant, mode: string): number | null;
}

/** Relue à chaque appel : l'ordre des `init` entre modules n'est pas garanti. */
function statesApi(): Partial<StatesApi> {
  const module = game.modules?.get(ENCOUNTERS_ID) as { api?: Partial<StatesApi> } | undefined;
  return module?.api ?? {};
}

/** Un état du combattant lui interdit-il cette action ? */
export function forbiddenByStatus(
  combatant: CosmereCombatant | null | undefined,
  item: object | null | undefined,
): boolean {
  if (!combatant?.actor) return false;
  return !!statesApi().getForbiddingStatus?.(combatant.actor, item);
}

export function standUpAvailable(): boolean {
  const { canStandUp, standUp } = statesApi();
  return !!canStandUp && !!standUp;
}

export const canStandUp = (combatant: CosmereCombatant): boolean =>
  !!statesApi().canStandUp?.(combatant);

export async function standUp(combatant: CosmereCombatant): Promise<void> {
  await statesApi().standUp?.(combatant);
}

/** L'action « Stand Up » qu'Advanced Cards (0.5.6) donne à un personnage Prone : elle remplace le bouton du HUD. */
const CARDS_STAND_UP = 'cac-stand-up';

export const hasStandUpAction = (actor: {
  actions: Iterable<{ system: { id?: string } }>;
}): boolean => [...actor.actions].some((action) => action.system.id === CARDS_STAND_UP);

/** La vitesse dans ce mode, en pieds, après les états ; `rate`, celle de la fiche, quand l'API manque. */
export function effectiveSpeed(combatant: CosmereCombatant, mode: string, rate: number): number {
  const { getSpeed } = statesApi();
  return getSpeed ? (getSpeed(combatant, mode) ?? 0) : rate;
}
