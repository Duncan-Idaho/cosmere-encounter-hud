/** Ce que le module emploie du système `cosmere-rpg` (3.1.2), à compléter à mesure des besoins. */

/** Les types d'acteur du système. */
export type CosmereActorType = 'character' | 'adversary';

/**
 * Un combattant, avec les classes d'Advanced Encounters (1.3.1) qui remplacent celles du système.
 * Un boss en a deux, réels : un en tour rapide, un en tour lent.
 */
export interface CosmereCombatant {
  readonly id: string | null;
  readonly actorId: string | null;
  readonly tokenId: string | null;
  readonly actor: { type: string } | null;
  readonly turnSpeed: 'fast' | 'slow';
  readonly activated: boolean;
  readonly isBoss: boolean;
  readonly isDefeated: boolean;
  readonly hidden: boolean;
  readonly isOwner: boolean;
  getFlag(scope: string, key: string): unknown;
  toggleTurnSpeed(): Promise<unknown>;
  markActivated(): Promise<unknown>;
}

export interface CosmereCombat {
  readonly started: boolean;
  /** `null` : personne n'agit. */
  readonly turn: number | null;
  /** Avec Advanced Encounters, celui qui agit. */
  readonly combatant: CosmereCombatant | null | undefined;
  readonly combatants: Iterable<CosmereCombatant>;
  setCurrentTurnFromCombatant(combatant: CosmereCombatant): Promise<unknown>;
  /** Avec Advanced Encounters, finit le tour : plus personne n'agit. */
  nextTurn(): Promise<unknown>;
}
