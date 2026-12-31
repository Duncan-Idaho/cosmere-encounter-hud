/**
 * Ce que les états changent au HUD, demandé au socle : actions interdites, tour rapide, vitesse. Aucune liste d'états
 * ici. Le réglage « Conditions apply to combatant actions and movement » d'Advanced Encounters est suivi pour les actions
 * interdites et pour la vitesse.
 */
import { ces } from '../enhanced-system';
import { encountersSetting } from '../settings';
import type { CosmereCombatant } from '../types/cosmere';
import type { MovementMode } from '../types/enhanced-system';

const conditionsApply = (): boolean => encountersSetting('conditionsApplyToActions') !== false;

/**
 * Pourquoi le socle refuse cet objet à cet acteur : `requirement`, ce que l'action exige (« Se relever » debout), qu'il
 * refuse toujours ; `state`, un état qui l'interdit, selon le réglage d'Advanced Encounters. `label` est sa phrase, déjà
 * traduite. `null` : permis.
 */
export function refusalOf(
  actor: object | null | undefined,
  item: object | null | undefined,
): { kind: 'requirement' | 'state'; label: string } | null {
  if (!actor || !item) return null;
  const { allowed, by } = ces().usable(actor, item);
  if (allowed) return null;
  const label = by?.label ?? '';
  // Une exigence de l'action a l'action pour source ; un état, son effet.
  if (by?.source.uuid === (item as { uuid?: string }).uuid) {
    return { kind: 'requirement', label };
  }
  return conditionsApply() ? { kind: 'state', label } : null;
}

/** Le socle refuse-t-il cet objet au combattant ? */
export const forbiddenFor = (
  combatant: CosmereCombatant | null | undefined,
  item: object | null | undefined,
): boolean => !!refusalOf(combatant?.actor, item);

/**
 * Ce qui prive cet acteur de tour rapide, à afficher (le nom de l'état, sinon celui de l'effet) ; `null` s'il est permis.
 */
export function noFastTurnReason(actor: object | null | undefined): string | null {
  if (!actor) return null;
  const { actions } = ces().data(actor);
  if (actions.fastTurn) return null;
  const { definitions } = ces().states;
  const cause =
    actions.modifiers.find(({ source }) =>
      definitions[source.status ?? '']?.changes.actions?.some(({ fastTurn }) => fastTurn === false),
    ) ??
    actions.modifiers.find(({ source }) => !source.status) ??
    actions.modifiers[0];
  const { status, label } = cause?.source ?? {};
  const condition = status
    ? (
        (CONFIG as unknown as { statusEffects: unknown }).statusEffects as {
          id: string;
          name?: string;
        }[]
      ).find(({ id }) => id === status)
    : undefined;
  return condition?.name ? game.i18n!.localize(condition.name) : (label ?? '');
}

export interface Speeds {
  /** Avant les états : les modes montrés et la référence d'une grille vide. */
  base: Record<string, number>;
  /** Après les états : ce que comptent les cases. */
  net: Record<string, number>;
}

const MODES: MovementMode[] = ['walk', 'swim', 'fly'];

/**
 * Les vitesses de chaque mode de la fiche (`rates`). La fiche n'est jamais réduite une seconde fois : la règle
 * `speed.net` du socle a pu le faire déjà. Le socle ne connaît pas les autres modes (`blink`) : ils ne subissent que ce
 * qui touche les trois siens.
 */
export function speeds(actor: object, rates: Record<string, number>): Speeds {
  const { speed } = ces().data(actor);
  const apply = conditionsApply();
  const all = MODES.map((mode) => speed[mode]);
  const stopped = all.every(({ movement }) => movement !== 'normal');
  const halved = all.every(({ value, system }) => value < system);
  const base: Speeds['base'] = {};
  const net: Speeds['net'] = {};
  for (const [mode, rate] of Object.entries(rates)) {
    const answer = speed[mode as MovementMode] as (typeof speed)[MovementMode] | undefined;
    base[mode] = answer?.system ?? rate;
    if (!apply) net[mode] = base[mode];
    else if (answer) net[mode] = answer.value;
    else net[mode] = stopped ? 0 : halved ? Math.ceil(rate / 2) : rate;
  }
  return { base, net };
}
