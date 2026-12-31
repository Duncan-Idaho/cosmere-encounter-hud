/**
 * La liste des infusions du personnage affiché (#166), sans Foundry : ce que chaque ligne dit, ce qui finit au début du
 * prochain tour et quels gestes sont possibles. Les règles sont celles du socle (`docs/api.md`, § 11).
 */
import { MODULE_ID } from '../constants';
import type { Translator } from '../portrait/format';
import type { Infusion } from '../types/enhanced-system';

/** Un round dure environ dix secondes (`infusions/upkeep.ts` du socle). */
const ROUNDS_PER_MINUTE = 6;

export type Gesture = 'reinfuse' | 'recover' | 'stop';

export interface InfusionContext {
  /** Celles qu'a faites le personnage (`ces.infusions.by`). */
  infusions: Infusion[];
  investiture: { value: number; max: number | null };
  /** Il est dans un combat démarré : hors rencontre, rien ne se dépense. */
  inCombat: boolean;
  dead: boolean;
  /** Hors de portée pour ce geste, et le MJ ne le permet pas. */
  outOfReach(infusion: Infusion, gesture: 'reinfuse' | 'recover'): boolean;
  surgeName(surge: string): string;
  /** Qui tient l'objet infusé, si ce n'est pas lui. */
  holderName(infusion: Infusion): string | null;
  /** Tient-il ou porte-t-il l'objet infusé ? */
  holds(infusion: Infusion): boolean;
  ranks(skill: string): number;
}

export interface GestureView {
  id: Gesture;
  label: string;
  icon: string;
  /** Pourquoi il est impossible ; vide : possible. */
  blocked: string;
  tooltip: string;
}

export interface InfusionRow {
  id: string;
  surge: string;
  /** Le porteur ou le lieu ; vide sur soi. */
  carrier: string;
  /** Les points restants, ou ce qui l'entretient. */
  state: string;
  ending: boolean;
  /** Les points que l'arrêter perdrait. */
  lost: number;
  gestures: GestureView[];
}

/** Celle qui porte les points : d'une cible en plus, l'infusion d'origine. */
const originOf = (infusion: Infusion, all: Infusion[]): Infusion =>
  (infusion.parent && all.find(({ id }) => id === infusion.parent)) || infusion;

/** Un point tombe-t-il au prochain tour de l'auteur ? */
function falls({ upkeep, progress }: Infusion, ranks: InfusionContext['ranks']): boolean {
  const { every = 1, units = 'rounds' } = upkeep;
  const amount = typeof every === 'number' ? every : ranks(every.ranks);
  const rounds = Math.max(1, amount) * (units === 'minutes' ? ROUNDS_PER_MINUTE : 1);
  return (progress ?? 0) + 1 >= rounds;
}

/** Maintenue sans dépense ; « à juger » (`ask`) n'est jamais jouée d'office. */
function free(infusion: Infusion, context: InfusionContext): boolean {
  const { free: kind } = infusion.upkeep;
  if (!kind || context.investiture.value < 1 || context.dead) return false;
  return kind !== 'held' || context.holds(infusion);
}

/** Ce qui finit au début du prochain tour si rien n'est ajouté. */
export function endingIds(context: InfusionContext): Set<string> {
  const ids = new Set<string>();
  if (!context.inCombat) return ids;
  const { infusions, ranks } = context;
  // Les infusions sur soi se paient dans l'ordre, sur la même investiture.
  let left = context.investiture.value;
  for (const infusion of infusions) {
    if (infusion.parent || !falls(infusion, ranks) || free(infusion, context)) continue;
    if (infusion.points === null) {
      if (left-- < 1) ids.add(infusion.id);
    } else if (infusion.points <= 1) ids.add(infusion.id);
  }
  for (const { id, parent } of infusions) if (parent && ids.has(parent)) ids.add(id);
  return ids;
}

const ICONS: Record<Gesture, string> = {
  reinfuse: 'fa-plus',
  recover: 'fa-rotate-left',
  stop: 'fa-xmark',
};

/** La première raison qui vaut, `null` : possible. */
function refusal(
  gesture: Gesture,
  points: number | null,
  infusion: Infusion,
  context: InfusionContext,
): string | null {
  if (gesture === 'stop') return null;
  const { value, max } = context.investiture;
  if (points === null) return 'own';
  if (context.dead) return 'dead';
  if (gesture === 'reinfuse' && value < 1) return 'empty';
  if (gesture === 'recover' && max !== null && value >= max) return 'full';
  // Agir sur une cible d'une infusion partagée agit sur toutes : la plus proche suffit.
  const root = originOf(infusion, context.infusions);
  const group = context.infusions.filter((each) => originOf(each, context.infusions) === root);
  return group.every((each) => context.outOfReach(each, gesture)) ? 'range' : null;
}

export function infusionRows(context: InfusionContext, i18n: Translator): InfusionRow[] {
  const key = (name: string) => `${MODULE_ID}.infusions.${name}`;
  const ending = endingIds(context);
  return context.infusions.map((infusion) => {
    const { points } = originOf(infusion, context.infusions);
    const own = infusion.target === 'self';
    const holder = context.holderName(infusion);
    const name = infusion.location ?? infusion.carrier.name;
    const gestures = (['reinfuse', 'recover', 'stop'] as const).map((id) => {
      const reason = refusal(id, points, infusion, context);
      const label = i18n.localize(key(id));
      const blocked = reason ? i18n.localize(key(`blocked.${reason}`)) : '';
      return {
        id,
        label,
        icon: ICONS[id],
        blocked,
        tooltip: blocked ? `${label} : ${blocked}` : label,
      };
    });
    return {
      id: infusion.id,
      surge: context.surgeName(infusion.surge),
      carrier: own ? '' : holder ? i18n.format(key('held'), { item: name, holder }) : name,
      state: points === null ? i18n.localize(key('own')) : i18n.format(key('points'), { points }),
      ending: ending.has(infusion.id),
      // Une cible en plus se libère seule, sans rien perdre.
      lost: infusion.parent ? 0 : (infusion.points ?? 0),
      gestures,
    };
  });
}
