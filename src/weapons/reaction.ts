/**
 * *Reactive Strike* ne lance aucune attaque : on l'utilise, puis on utilise l'arme. Le HUD enchaîne les deux, et
 * retient la frappe « due » quand la seconde n'est pas partie (abandon, ou Reactive Strike lancée hors du HUD).
 */
import { actionButtonState, isCurrent, type TurnRights } from '../combat/turn';
import { forbiddenByStatus } from '../conditions/forbidden';
import { SYSTEM_ID } from '../constants';
import type { ArmedActor, CosmereCombat, CosmereCombatant, HeldItem } from '../types/cosmere';
import { isUnarmedAttack } from './strikes';

/** Le `system.id` du système, puis celui des Handbooks. */
const REACTIVE_IDS = ['reactive_strike', 'reactive-strike'];

/** Posé par le système quand une utilisation a abouti : coût accepté et message envoyé. */
const USE_ITEM = `${SYSTEM_ID}.useItem`;

type Identified = { system: { id?: string } };

export const isReactiveStrike = (action: Identified) =>
  REACTIVE_IDS.includes(action.system.id ?? '');

/** L'action de base *Strike*, qui n'attaque pas non plus. */
export const isBasicStrike = (action: Identified) => action.system.id === 'strike';

export function reactiveStrikeOf(actor: ArmedActor): HeldItem | null {
  return (
    [...actor.actions].find(
      (action) => isReactiveStrike(action) && action.parent?.hasUsableActions !== false,
    ) ?? null
  );
}

export function focusCost(action: HeldItem): number {
  return (action.system.activation?.consumption ?? [])
    .filter(({ resource }) => resource === 'foc')
    .reduce((sum, { value }) => sum + value.min, 0);
}

/**
 * Ce que vaut un clic sur une arme : la frappe ordinaire, Reactive Strike puis la frappe, ou la frappe d'une
 * Reactive Strike déjà payée.
 */
export type StrikeMode = 'normal' | 'reaction' | 'owed';

export function strikeMode({
  combat,
  combatant,
  rights,
  reaction,
  owed = false,
  conditions = false,
  strikeId,
}: {
  combat: CosmereCombat | null | undefined;
  combatant: CosmereCombatant | null | undefined;
  rights: TurnRights;
  /** La Reactive Strike de l'acteur. */
  reaction: HeldItem | null;
  owed?: boolean;
  /** Les états interdisent-ils des actions (fork d'Advanced Encounters) ? */
  conditions?: boolean;
  /** `system.id` de la frappe de l'arme. */
  strikeId?: string;
}): StrikeMode {
  if (!combat?.started || !combatant) return 'normal';
  const statuses = conditions ? combatant.actor?.statuses : undefined;
  if (forbiddenByStatus(statuses, strikeId)) return 'normal';
  if (owed) return 'owed';
  if (!reaction || isCurrent(combat, combatant)) return 'normal';
  // Une réaction disponible et permise par les états : comme le grisé du bouton Reactive Strike.
  const barred = forbiddenByStatus(statuses, reaction.system.id);
  return actionButtonState('reaction', combat, combatant, rights, barred).grayed
    ? 'normal'
    : 'reaction';
}

/** Les acteurs (`uuid`) dont la Reactive Strike est payée et la frappe pas encore partie ; propre à ce client. */
export const owedStrikes = new Set<string>();

type UseHook = (item: HeldItem, options: { actor?: { uuid: string } | null }) => void;

const hooks = () =>
  Hooks as unknown as {
    on(name: string, hook: (...args: never[]) => void): number;
    off(name: string, hook: number): void;
  };

/**
 * Utilise l'action et dit si elle a abouti. Sans jet, le système rend `null` aussi bien pour un succès que pour un
 * abandon : seul son hook le dit.
 */
export async function useConfirmed(action: HeldItem, actor: Actor): Promise<boolean> {
  let used = false;
  const hook: UseHook = (item) => {
    if (item.uuid === action.uuid) used = true;
  };
  const id = hooks().on(USE_ITEM, hook);
  try {
    await action.use({ actor });
  } finally {
    hooks().off(USE_ITEM, id ?? (hook as unknown as number));
  }
  return used;
}

/** Suit les Reactive Strike et les frappes de ce client ; la frappe due se perd au début du tour suivant. */
export function watchOwedStrikes(changed: () => void): void {
  const forget = (uuid: string | undefined) => {
    if (uuid && owedStrikes.delete(uuid)) changed();
  };
  hooks().on(USE_ITEM, ((item, { actor }) => {
    if (!actor) return;
    const combat = game.combat as unknown as CosmereCombat | null | undefined;
    if (isReactiveStrike(item)) {
      if (!combat?.started) return;
      owedStrikes.add(actor.uuid);
      changed();
    } else if ((item as { isStrikeAction?: boolean }).isStrikeAction || isUnarmedAttack(item)) {
      forget(actor.uuid);
    }
  }) as UseHook);
  hooks().on('updateCombat', (combat: CosmereCombat, changes: object) => {
    if (!('turn' in changes) && !('round' in changes)) return;
    forget((combat.combatant?.actor as { uuid?: string } | null | undefined)?.uuid);
  });
  hooks().on('deleteCombat', () => {
    if (!owedStrikes.size) return;
    owedStrikes.clear();
    changed();
  });
}
