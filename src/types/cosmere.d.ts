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
