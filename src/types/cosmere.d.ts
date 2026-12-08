/** Ce que le module emploie du système `cosmere-rpg` (3.1.2), à compléter à mesure des besoins. */

/** Les types d'acteur du système. */
export type CosmereActorType = 'character' | 'adversary';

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
  use(options: { actor: CosmereActor }): Promise<unknown>;
}

export type CosmereActor = Actor.Implementation & { actions: readonly CosmereAction[] };
