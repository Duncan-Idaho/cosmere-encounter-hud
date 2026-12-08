/** Ce que le module emploie du système `cosmere-rpg` (3.1.2), à compléter à mesure des besoins. */

/** Les types d'acteur du système. */
export type CosmereActorType = 'character' | 'adversary';

/** Les listes de `CONFIG.COSMERE`, que le système et les modules complètent. */
export interface CosmereConfig {
  attributeGroups: Record<string, { label: string; attributes: string[] }>;
  attributes: Record<string, { label: string }>;
  skills: Record<
    string,
    { label: string; attribute: string; core?: boolean; hiddenUntilAcquired?: boolean }
  >;
}

/** `actor.system.skills.<id>`. */
export interface CosmereSkill {
  rank: number;
  mod: { value: number; bonus?: number; useOverride?: boolean; override?: number };
  /** Compétences hors tronc seulement. */
  unlocked?: boolean;
}

/** Ce que le tiroir lit d'un acteur. */
export interface CosmereSkillActor {
  system: {
    attributes: Record<string, { value: number; bonus: number }>;
    skills: Record<string, CosmereSkill>;
  };
  powers?: { system: { skill?: string | null }; img?: string | null }[];
  rollSkill?(skillId: string): Promise<unknown>;
}

export interface CosmereResource {
  value: number;
  /** Valeur dérivée du système : `value` tient compte du remplacement et du bonus. */
  max: { value: number };
}

export interface CosmereItem {
  id: string;
  name: string;
  img: string;
  type: string;
  system: {
    /** Blessure : son type (`CONFIG.COSMERE.injury.types`). */
    type?: string;
    /** Blessure : jours. */
    duration?: { remaining: number | null };
  };
}

/** Un `Item` de type `action`, propre à l'acteur ou contenu dans l'un de ses objets. */
export interface CosmereAction {
  name: string;
  img: string;
  uuid: string;
  /** La frappe éphémère d'une arme. */
  isStrikeAction: boolean;
  /** L'acteur, ou l'objet qui la contient (seul à avoir `hasUsableActions`). */
  parent: { documentName: string; hasUsableActions?: boolean } | null;
  system: {
    activation?: {
      type?: string;
      cost?: { type?: string | null; value?: number | null };
      consumption?: { resource: string; value: { min: number; max: number } }[];
    };
    description?: { value?: string | null; short?: string | null };
    skillTest?: { skill?: string | null; resolvedSkill?: string | null };
    damage?: { formula?: string | null; type?: string | null };
    resources?: { uses?: { value: number; max: number } | null };
  };
  use(options: { actor: CosmereActionActor }): Promise<unknown>;
}

/** Ce que les actions et le pack d'actions emploient en plus de l'acteur. */
export interface CosmereActionActor extends CosmereActor {
  name: string;
  isOwner: boolean;
  actions: readonly CosmereAction[];
  getRollData(): Record<string, unknown>;
  createEmbeddedDocuments(type: 'Item', data: object[]): Promise<unknown>;
}

export interface CosmereActor {
  uuid: string;
  type: string;
  items: Iterable<CosmereItem>;
  system: { resources: Partial<Record<'hea' | 'foc' | 'inv', CosmereResource>> };
  /** Dialogue puis jet de récupération ; sans effet hors personnage. */
  shortRest(): Promise<void>;
  /** Dialogue de confirmation, puis PV et focalisation au maximum. */
  longRest(): Promise<void>;
}

export type CosmereInjuryTypes = Record<string, { label: string } | undefined>;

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
