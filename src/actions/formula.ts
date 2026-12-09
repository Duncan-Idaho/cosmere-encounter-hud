/**
 * Formule de dégâts affichée dans une infobulle : les `@…` remplacés comme le fait le système pour
 * la fenêtre d'attaque (`Item#getDamageRollData`), avec `0` pour ce qui manque.
 */

export interface DamageSource {
  formula?: string | null;
  resolvedSkill?: string | null;
  resolvedAttribute?: string | null;
}

export interface FormulaActor {
  getRollData(): object;
  system?: {
    skills?: Record<string, { rank: number; mod?: { bonus?: number } } | undefined>;
    attributes?: Record<string, { value: number; bonus?: number } | undefined>;
  };
}

/** Données de jet d'un acteur pour les dégâts : `@mod`, `@skill.rank`, `@attribute`, puis les siennes. */
export function damageRollData(actor: FormulaActor, damage: DamageSource): Record<string, unknown> {
  const skillId = damage.resolvedSkill ?? null;
  const attributeId = damage.resolvedAttribute ?? null;
  const skill = (skillId ? actor.system?.skills?.[skillId] : null) ?? {
    rank: 0,
    mod: { bonus: 0 },
  };
  const attribute = (attributeId ? actor.system?.attributes?.[attributeId] : null) ?? {
    value: 0,
    bonus: 0,
  };
  const mod = skill.rank + (skill.mod?.bonus ?? 0) + attribute.value + (attribute.bonus ?? 0);
  return {
    ...actor.getRollData(),
    mod,
    skill: { id: skillId, rank: skill.rank, mod, attribute: attributeId },
    attribute: attribute.value,
  };
}

/** `replace` : `Roll.replaceFormulaData` de Foundry. */
export function resolveDamage(
  damage: DamageSource | null | undefined,
  actor: FormulaActor,
  replace: (formula: string, data: Record<string, unknown>, options: { missing: string }) => string,
): string {
  if (!damage?.formula) return '';
  return replace(damage.formula, damageRollData(actor, damage), { missing: '0' });
}
