/**
 * Règles du tour avec Advanced Encounters, sans effet de bord. Pas d'initiative : les combattants
 * jouent par phases (PJ rapides, PNJ rapides, PJ lents, PNJ lents), dans l'ordre voulu à l'intérieur.
 */
import { ENCOUNTERS_ID } from '../constants';
import type { CosmereCombat, CosmereCombatant } from '../types/cosmere';

/** Rang de la phase, de 0 à 3 ; `null` pour un acteur étranger au système. */
export function phaseOf(combatant: CosmereCombatant): number | null {
  const type = combatant.actor?.type;
  if (type !== 'character' && type !== 'adversary') return null;
  return (combatant.turnSpeed === 'fast' ? 0 : 2) + (type === 'character' ? 0 : 1);
}

/**
 * Les phases précédentes ont-elles agi ? Les vaincus n'agiront pas ; les masqués sont ignorés,
 * sans quoi un joueur attendrait un combattant qu'il ne voit pas.
 */
function previousPhasesDone(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  const phase = phaseOf(combatant);
  if (phase === null) return false;
  return Array.from(combat.combatants).every((other) => {
    const otherPhase = phaseOf(other);
    return (
      otherPhase === null ||
      otherPhase >= phase ||
      other.activated ||
      other.isDefeated ||
      other.hidden
    );
  });
}

export function canStartTurn(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  return (
    combat.started &&
    combat.turn === null &&
    combatant.isOwner &&
    !combatant.activated &&
    previousPhasesDone(combat, combatant)
  );
}

export function canEndTurn(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  return combat.started && combatant.isOwner && combat.combatant?.id === combatant.id;
}

export function canToggleSpeed(combatant: CosmereCombatant): boolean {
  return combatant.isOwner && !combatant.isBoss && !combatant.activated;
}

/** L'acteur affiché par le HUD. */
export interface TurnActor {
  id: string | null;
  /** Acteur d'un jeton non lié. */
  isToken?: boolean;
  token?: { id: string | null } | null;
}

/** Les combattants de l'acteur, dans l'ordre des phases (deux pour un boss). */
export function actorCombatants(
  combat: CosmereCombat,
  actor: TurnActor,
  tokenId?: string | null,
): CosmereCombatant[] {
  let entries = Array.from(combat.combatants).filter((c) => c.actorId === actor.id);
  if (actor.isToken) {
    entries = entries.filter((c) => c.tokenId === actor.token?.id);
  } else if (entries.some((c) => c.tokenId === tokenId)) {
    entries = entries.filter((c) => c.tokenId === tokenId);
  }
  return entries.sort((a, b) => (phaseOf(a) ?? 4) - (phaseOf(b) ?? 4));
}

/** L'entrée sur laquelle agit le HUD : celle qui joue, sinon la prochaine à jouer, sinon la dernière. */
export function turnEntry(
  combat: CosmereCombat,
  entries: CosmereCombatant[],
): CosmereCombatant | null {
  return (
    entries.find((c) => c.id === combat.combatant?.id) ??
    entries.find((c) => !c.activated) ??
    entries.at(-1) ??
    null
  );
}

export interface PipRow {
  kind: 'action' | 'reaction';
  /** Nom d'un groupe supplémentaire ; `null` pour le groupe de base. */
  name: string | null;
  max: number;
  remaining: number;
}

/** Actions et réactions restantes, lues dans les flags d'Advanced Encounters. */
export function pipRows(combatant: CosmereCombatant): PipRow[] {
  const rows = (kind: PipRow['kind'], flag: string): PipRow[] => {
    const groups = combatant.getFlag(ENCOUNTERS_ID, flag);
    if (!Array.isArray(groups)) return [];
    return (groups as { max: number; remaining: number; name: string }[]).map(
      ({ max, remaining, name }) => ({
        kind,
        name: name === 'base' ? null : name,
        max,
        remaining,
      }),
    );
  };
  return [...rows('action', 'actionsAvailableGroups'), ...rows('reaction', 'reactionsAvailable')];
}

export interface ActionRow {
  /** Nom d'un groupe supplémentaire ; `null` pour le groupe de base. */
  name: string | null;
  /** Un élément par action ou réaction, `true` si consommée ; les consommées d'abord. */
  actions: boolean[];
  reactions: boolean[];
}

const spent = ({ max, remaining }: PipRow) =>
  Array.from({ length: Math.max(0, max) }, (_, index) => index < max - Math.max(0, remaining));

/** Une ligne par groupe d'Advanced Encounters : actions et réactions de même nom ensemble. */
export function actionRows(combatant: CosmereCombatant): ActionRow[] {
  const rows = new Map<string | null, ActionRow>();
  for (const pips of pipRows(combatant)) {
    const row = rows.get(pips.name) ?? { name: pips.name, actions: [], reactions: [] };
    row[pips.kind === 'action' ? 'actions' : 'reactions'].push(...spent(pips));
    rows.set(pips.name, row);
  }
  return [...rows.values()];
}
