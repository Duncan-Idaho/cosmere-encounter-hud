// Les états du système dans l'onglet « états » d'Argon 5 et 6 : niveau d'un état cumulable (Épuisé) et
// changement d'un clic, comme sur la fiche du système (composant des conditions de l'acteur). Argon 4 n'a
// pas cet onglet : rien ne l'appelle en V13. Un niveau se change par le socle, qui fait écrire le MJ actif au besoin ; la
// valeur d'Afflicted, Enhanced, Diminished et Depleted se demande dans sa fenêtre, celle de la fiche.
import { ces, warnRefused } from '../enhanced-system';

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
  uuid: string;
}

export interface ConditionActor {
  statuses: Set<string>;
  appliedEffects: ConditionEffect[];
  toggleStatusEffect(statusId: string, options?: { overlay?: boolean }): Promise<unknown>;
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
 * Clic droit (`delta` -1) : descend un état cumulable d'un niveau, et le retire sous 1 ; un autre état se pose en grande icône
 * sur le jeton (surimpression) ou se retire, comme le clic droit de la palette du jeton.
 */
export async function changeCondition(
  actor: ConditionActor,
  statusId: string,
  delta: number,
): Promise<void> {
  if (!statusConfig(statusId)?.stackable) {
    const options = { overlay: delta < 0 };
    // Vrai : le socle a pris le geste, sa fenêtre a demandé la valeur.
    if (await ces().states.manage(actor, statusId, options)) return;
    await actor.toggleStatusEffect(statusId, options);
    return;
  }
  // L'effet posé pour l'état lui-même : celui d'un talent ou d'un objet n'est pas retiré d'ici.
  const own = actor.appliedEffects.find(
    (effect) => effect.isCondition && effect.statuses.has(statusId),
  );
  if (delta < 0 && !own) return;
  const result =
    delta > 0
      ? await ces().states.apply(actor, statusId, { levels: 1 })
      : await ces().states.remove(actor, own!.uuid, { levels: 1 });
  if (!result.ok) warnRefused(result.refused);
}
