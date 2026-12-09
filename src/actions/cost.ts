import { MODULE_ID } from '../constants';
import type { CosmereAction } from '../types/cosmere';
import { isUnarmedAttack } from '../weapons/strikes';

/** Les panneaux d'actions, dans l'ordre d'affichage. */
export const ACTION_COSTS = ['act1', 'act2', 'act3', 'free', 'reaction', 'special'] as const;
export type ActionCost = (typeof ACTION_COSTS)[number];

/** La clé de traduction d'un coût : celle du système quand il le nomme. */
export const COST_LABELS: Record<ActionCost, string> = {
  act1: `${MODULE_ID}.cost.act1`,
  act2: `${MODULE_ID}.cost.act2`,
  act3: `${MODULE_ID}.cost.act3`,
  free: 'COSMERE.Actor.ActionCosts.FreeAction',
  reaction: 'COSMERE.Actor.ActionCosts.Reaction',
  special: 'COSMERE.Actor.ActionCosts.Special',
};

/**
 * Les glyphes de la police du système, *Cosmere Dingbats* (`--cosmere-font-icons`) : ceux de son
 * gabarit de liste d'actions (`1`, `2`, `3` ; `cosmereDingbat` donne `r` et `0` pour la réaction et
 * l'action libre, `*` pour la spéciale).
 */
export const COST_GLYPHS: Record<ActionCost, string> = {
  act1: '1',
  act2: '2',
  act3: '3',
  free: '0',
  reaction: 'r',
  special: '*',
};

/** Le panneau d'une action ; `null` quand elle n'a pas de coût d'activation. */
export function actionCost(action: CosmereAction): ActionCost | null {
  const { type, value } = action.system.activation?.cost ?? {};
  switch (type) {
    case 'act':
      // Sans nombre, ou à zéro : rangée avec les actions à une.
      return value === 2 ? 'act2' : value === 3 ? 'act3' : 'act1';
    case 'fre':
      return 'free';
    case 'rea':
      return 'reaction';
    case 'spe':
      return 'special';
    default:
      return null;
  }
}

/**
 * Les actions de l'acteur à montrer, par panneau puis par nom : sans les frappes des armes ni
 * l'attaque à mains nues (panneau de frappe), ni, comme la fiche, les actions d'un objet à équiper
 * qui ne l'est pas (elles ne sont pas utilisables : l'équiper les fait paraître). `actor.actions`
 * suffit : seuls des actions se rangent dans un objet, et rien ne se range dans une action.
 */
export function groupActionsByCost(
  actions: Iterable<CosmereAction>,
): Record<ActionCost, CosmereAction[]> {
  const groups = Object.fromEntries(ACTION_COSTS.map((cost) => [cost, []])) as unknown as Record<
    ActionCost,
    CosmereAction[]
  >;
  for (const action of actions) {
    // Une action propre à l'acteur a pour parent l'acteur, qui n'a pas `hasUsableActions`.
    if (action.isStrikeAction || isUnarmedAttack(action)) continue;
    if (action.parent?.hasUsableActions === false) continue;
    const cost = actionCost(action);
    if (cost) groups[cost].push(action);
  }
  for (const group of Object.values(groups)) group.sort((a, b) => a.name.localeCompare(b.name));
  return groups;
}
