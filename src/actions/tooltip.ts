import { MODULE_ID } from '../constants';
import type { ArgonTooltipData } from '../types/argon';
import type { CosmereAction } from '../types/cosmere';
import { actionCost, COST_LABELS } from './cost';

type Labels = Record<string, { label: string } | undefined>;

export interface TooltipContext {
  localize(key: string): string;
  /** Argon n'échappe pas le HTML des infobulles. */
  escape(text: string): string;
  /** Les `@…` d'une formule de dégâts, remplacés par les valeurs de l'acteur. */
  resolveDamage(damage: NonNullable<CosmereAction['system']['damage']>): string;
  /** Liens, jets et enrichisseurs du système. */
  enrich(html: string): Promise<string>;
  /** Extraits de `CONFIG.COSMERE`. */
  config: { skills: Labels; damageTypes: Labels; resources: Labels };
}

export async function actionTooltipData(
  action: CosmereAction,
  { localize, escape, enrich, resolveDamage, config }: TooltipContext,
): Promise<ArgonTooltipData> {
  const { activation, skillTest, damage, resources, description } = action.system;
  const name = (labels: Labels, id: string) => {
    const label = labels[id]?.label;
    return label ? localize(label) : escape(id);
  };
  // Argon traduit lui-même les libellés des détails.
  const detail = (key: string, value: string) => ({ label: `${MODULE_ID}.tooltip.${key}`, value });

  const details = [];
  const skill = skillTest?.resolvedSkill ?? skillTest?.skill;
  if (activation?.type === 'skill_test' && skill && skill !== 'default') {
    details.push(detail('test', name(config.skills, skill)));
  }
  if (damage?.formula) {
    const type = damage.type ? ` ${name(config.damageTypes, damage.type)}` : '';
    details.push(detail('damage', `${escape(resolveDamage(damage))}${type}`));
  }
  if (resources?.uses) {
    details.push(detail('uses', `${resources.uses.value} / ${resources.uses.max}`));
  }
  const consumed = (activation?.consumption ?? []).map(({ resource, value }) => {
    const { min, max } = value;
    const amount = min === max ? `${min}` : `${min}–${max < 0 ? '∞' : max}`;
    return `${amount} ${name(config.resources, resource)}`;
  });
  if (consumed.length) details.push(detail('consumes', consumed.join(', ')));

  const cost = actionCost(action);
  return {
    title: escape(action.name),
    subtitle: cost ? localize(COST_LABELS[cost]) : '',
    description: await enrich(description?.value || description?.short || ''),
    details,
  };
}
