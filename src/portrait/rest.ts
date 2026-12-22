import { MODULE_ID } from '../constants';
import type { CosmereActor } from '../types/cosmere';

export interface CombatLike {
  started: boolean;
  combatants: Iterable<{ actor: { uuid: string } | null }>;
}

/** Vrai si l'acteur est combattant d'un combat démarré, quel que soit celui qui est affiché. */
export function isInCombat(actor: { uuid: string }, combats: Iterable<CombatLike>): boolean {
  return Array.from(combats).some(
    (combat) =>
      combat.started &&
      Array.from(combat.combatants).some((combatant) => combatant.actor?.uuid === actor.uuid),
  );
}

/** Comme la fiche du système, seuls les personnages se reposent ; ici, hors combat. */
export function canRest(actor: CosmereActor | null, combats: Iterable<CombatLike>): boolean {
  // Argon garde ses composants après la fermeture du HUD, sans acteur.
  return !!actor && actor.type === 'character' && !isInCombat(actor, combats);
}

/** Boutons au format de `ButtonHud` d'Argon, qui traduit les libellés. */
export function restButtons(actor: CosmereActor | null) {
  if (!actor) return [];
  return [
    {
      label: `${MODULE_ID}.rest.short`,
      icon: 'fas fa-mug-hot',
      onClick: () => void actor.shortRest(),
    },
    { label: `${MODULE_ID}.rest.long`, icon: 'fas fa-bed', onClick: () => void actor.longRest() },
  ];
}
