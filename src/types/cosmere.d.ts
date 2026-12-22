/** Ce que le module emploie du système `cosmere-rpg` (3.1.2), à compléter à mesure des besoins. */

/** Les types d'acteur du système. */
export type CosmereActorType = 'character' | 'adversary';

export type EquipHand = 'main_hand' | 'off_hand';

/** Champs d'équipement d'une arme, d'une armure ou d'un équipement (valeurs préparées). */
export interface EquippableData {
  equipped?: boolean;
  alwaysEquipped?: boolean;
  equip?: {
    type?: 'wear' | 'hold' | 'equip' | null;
    hold?: 'one_handed' | 'two_handed' | null;
    hand?: EquipHand | null;
  };
}

type Labels = Record<string, { label: string } | undefined>;

/** Les listes de `CONFIG.COSMERE`, que le système et les modules complètent. */
export interface CosmereConfig {
  attributeGroups: Record<string, { label: string; attributes: string[] }>;
  attributes: Record<string, { label: string }>;
  skills: Record<
    string,
    { label: string; attribute: string; core?: boolean; hiddenUntilAcquired?: boolean }
  >;
}

/** Ce que l'infobulle d'une frappe lit en plus. */
export interface CosmereWeaponConfig {
  skills: Labels;
  damageTypes: Labels;
  attack: { types: Labels };
  items: { equip: { hold: Labels; hand: Labels } };
  traits: { weaponTraits: Labels };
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

/** Un objet vu par le panneau de frappe et les jeux d'armes : arme, équipement tenu ou action. */
export interface HeldItem extends CosmereItem {
  uuid: string;
  system: CosmereItem['system'] &
    EquippableData & {
      /** Identifiant métier, distinct de `id`. */
      id?: string;
      description?: { value?: string };
      attack?: {
        type?: string;
        range?: { value?: number | null; long?: number | null; unit?: string | null } | null;
      };
      traits?: Record<string, { active?: boolean; value?: number | null }>;
      resources?: { ammo?: { value: number; max: number } | null };
      skillTest?: { resolvedSkill?: string | null };
      /** Sur une action seulement. */
      activation?: CosmereAction['system']['activation'];
      damage?: {
        formula?: string | null;
        type?: string | null;
        resolvedSkill?: string | null;
        resolvedAttribute?: string | null;
      };
    };
  isEquippable(): boolean;
  /** La frappe d'une arme : action éphémère, recréée à chaque préparation de l'arme. */
  strikeAction?: HeldItem | null;
  /** La frappe éphémère d'une arme (actions seulement). */
  isStrikeAction?: boolean;
  /** Sur une action : l'acteur, ou l'objet qui la contient. */
  parent?: CosmereAction['parent'];
  /** Sur une action seulement. */
  use(options?: { actor?: Actor }): Promise<unknown>;
}

/** Un `Item` de type `action`, propre à l'acteur ou contenu dans l'un de ses objets. */
export interface CosmereAction {
  /** Identifiant de l'objet, propre à son acteur. */
  id?: string;
  name: string;
  img: string;
  uuid: string;
  /** La frappe éphémère d'une arme. */
  isStrikeAction: boolean;
  /** L'acteur, ou l'objet qui la contient (seul à avoir `hasUsableActions`). */
  parent: { documentName: string; hasUsableActions?: boolean } | null;
  system: {
    /** Identifiant métier, indépendant de la langue. */
    id?: string;
    activation?: {
      type?: string;
      cost?: { type?: string | null; value?: number | null };
      consumption?: { resource: string; value: { min: number; max: number } }[];
    };
    description?: { value?: string | null; short?: string | null };
    skillTest?: { skill?: string | null; resolvedSkill?: string | null };
    damage?: {
      formula?: string | null;
      type?: string | null;
      resolvedSkill?: string | null;
      resolvedAttribute?: string | null;
    };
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

/** L'acteur vu par le panneau de frappe et les jeux d'armes. */
export interface ArmedActor {
  type?: string;
  items: Iterable<HeldItem>;
  /** Les actions de l'acteur et celles que portent ses objets. */
  actions: Iterable<HeldItem>;
  updateEmbeddedDocuments(type: 'Item', updates: ItemUpdate[]): Promise<unknown>;
}

export interface ItemUpdate {
  _id: string;
  'system.equipped': boolean;
  'system.equip.hand'?: EquipHand;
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
  readonly actor: { type: string; statuses?: Set<string> } | null;
  readonly turnSpeed: 'fast' | 'slow';
  readonly activated: boolean;
  readonly isBoss: boolean;
  readonly isDefeated: boolean;
  readonly hidden: boolean;
  readonly isOwner: boolean;
  getFlag(scope: string, key: string): unknown;
  toggleTurnSpeed(): Promise<unknown>;
  markActivated(): Promise<unknown>;
  /** D'Advanced Encounters (comme l'original) : un groupe d'actions ou de réactions peut-il payer cet objet, en entier ? */
  canUseItem?(item: object): boolean;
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
