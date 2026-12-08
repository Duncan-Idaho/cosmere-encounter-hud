/** Ce que le module emploie du système `cosmere-rpg` (3.1.2), à compléter à mesure des besoins. */

/** Les types d'acteur du système. */
export type CosmereActorType = 'character' | 'adversary';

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
