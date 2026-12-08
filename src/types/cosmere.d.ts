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

export interface CosmereItem {
  readonly id: string;
  readonly uuid: string;
  readonly name: string;
  readonly img: string;
  readonly type: string;
  readonly system: EquippableData & {
    /** Identifiant métier, distinct de `id`. */
    id?: string;
    description?: { value?: string };
    attack?: {
      type?: string;
      range?: { value?: number | null; long?: number | null; unit?: string | null } | null;
    };
    traits?: Record<string, { active?: boolean; value?: number | null }>;
    resources?: { ammo?: { value: number; max: number } | null };
    activation?: { cost?: { value?: number | null; type?: string | null } };
    skillTest?: { skill?: string | null; resolvedSkill?: string | null };
    damage?: { formula?: string | null; type?: string | null };
  };
  isEquippable(): boolean;
  /** La frappe d'une arme : action éphémère, recréée à chaque préparation de l'arme. */
  readonly strikeAction?: CosmereItem | null;
  /** Sur une action seulement. */
  use(options?: { actor?: Actor }): Promise<unknown>;
}

/** L'acteur, vu par le HUD. */
export interface CosmereActor {
  readonly items: Iterable<CosmereItem>;
  /** Les actions de l'acteur et celles que portent ses objets. */
  readonly actions: Iterable<CosmereItem>;
  updateEmbeddedDocuments(type: 'Item', updates: ItemUpdate[]): Promise<unknown>;
}

type Labels = Record<string, { label: string } | undefined>;

/** Les libellés de `CONFIG.COSMERE` que le module lit. */
export interface CosmereConfig {
  skills: Labels;
  damageTypes: Labels;
  attack: { types: Labels };
  items: { equip: { hold: Labels; hand: Labels } };
  traits: { weaponTraits: Labels };
}

export interface ItemUpdate {
  _id: string;
  'system.equipped': boolean;
  'system.equip.hand'?: EquipHand;
}
