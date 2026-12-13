// Les états du système dans l'onglet « états » d'Argon 5 et 6 : niveau d'un état cumulable (Épuisé) et
// changement d'un clic, comme sur la fiche du système (composant des conditions de l'acteur). Argon 4 n'a
// pas cet onglet : rien ne l'appelle en V13.

/** Ce que le système dit d'un état (`CONFIG.COSMERE.statuses.<id>`). */
export interface CosmereStatus {
  stackable?: boolean;
  /** La fiche affiche Épuisé en négatif : `-2`. */
  stacksDisplayTransform?: (stacks: number) => string;
}

/** Un effet actif de l'acteur, ce qu'on en lit. */
export interface ConditionEffect {
  statuses: Set<string>;
  /** `system.stacks`, 1 par défaut. */
  stacks: number;
  /** Effet posé pour l'état lui-même (et non par un talent ou un objet). */
  isCondition: boolean;
  update(data: { system: { stacks: number } }): Promise<unknown>;
}

export interface ConditionActor {
  statuses: Set<string>;
  appliedEffects: ConditionEffect[];
  toggleStatusEffect(statusId: string): Promise<unknown>;
}

/**
 * Le niveau tel qu'Argon le lit : comparé à 0 (`value > 0`), puis écrit dans la pastille (`${value}`).
 * Il vaut le cumul et s'écrit comme sur la fiche.
 */
class Stacks {
  constructor(
    private readonly count: number,
    private readonly text: string,
  ) {}
  valueOf(): number {
    return this.count;
  }
  toString(): string {
    return this.text;
  }
}

const statusConfig = (statusId: string): CosmereStatus | undefined =>
  (CONFIG.COSMERE as unknown as { statuses?: Record<string, CosmereStatus> }).statuses?.[statusId];

/** Le niveau d'un état cumulable présent ; `null` sinon (Argon affiche alors une case à cocher). */
export function conditionLevel(actor: ConditionActor, statusId: string): { value: number } | null {
  const config = statusConfig(statusId);
  if (!config?.stackable || !actor.statuses.has(statusId)) return null;
  const count = actor.appliedEffects
    .filter((effect) => effect.statuses.has(statusId))
    .reduce((total, effect) => total + effect.stacks, 0);
  const text = config.stacksDisplayTransform?.(count) ?? String(count);
  return { value: new Stacks(count, text) as unknown as number };
}

/**
 * Clic (`delta` 1) : pose ou retire l'état, ou monte d'un niveau un état cumulable déjà posé.
 * Clic droit (`delta` -1) : descend d'un niveau, et retire l'état sous 1 ; rien sur un état simple.
 */
export async function changeCondition(
  actor: ConditionActor,
  statusId: string,
  delta: number,
): Promise<void> {
  const own = actor.appliedEffects.find(
    (effect) => effect.isCondition && effect.statuses.has(statusId),
  );
  if (statusConfig(statusId)?.stackable && own) {
    const stacks = own.stacks + delta;
    if (stacks > 0) await own.update({ system: { stacks } });
    else await actor.toggleStatusEffect(statusId);
  } else if (delta > 0) {
    await actor.toggleStatusEffect(statusId);
  }
}
