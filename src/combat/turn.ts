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

/** Règle du tour : commencer demande un combat démarré, personne qui agit, et les phases précédentes jouées. */
export function canStartTurn(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  return (
    combat.started &&
    combat.turn === null &&
    !combatant.activated &&
    previousPhasesDone(combat, combatant)
  );
}

export function isCurrent(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  return combat.started && combat.combatant?.id === combatant.id;
}

/** Qui peut agir malgré un bouton grisé (réglage de monde). */
export type ForceMode = 'none' | 'gm' | 'all';

/** Réglage « check action usability » d'Advanced Encounters ; `none` sans lui. */
export type UsabilityMode = 'none' | 'warn' | 'block';

export interface TurnRights {
  isGM: boolean;
  force: ForceMode;
  /** Le clic d'un tour rapide interdit : refusé à tous en `block` ; sinon à qui peut forcer, averti en `warn`. */
  usability?: UsabilityMode;
}

/** États qui interdisent le tour rapide (règles : Surprised et Unconscious). */
export const NO_FAST_TURN_STATUSES = ['surprised', 'unconscious'] as const;
export type NoFastTurnStatus = (typeof NO_FAST_TURN_STATUSES)[number];

/** L'état qui interdit le tour rapide à ce combattant, s'il en a un. */
export function noFastTurnStatus(combatant: CosmereCombatant): NoFastTurnStatus | null {
  const statuses = combatant.actor?.statuses;
  return NO_FAST_TURN_STATUSES.find((id) => statuses?.has(id)) ?? null;
}

export const mayForce = ({ isGM, force }: TurnRights): boolean =>
  force === 'all' || (force === 'gm' && isGM);

/**
 * Un tour rapide ou une action interdits par un état sont des boutons grisés : le clic suit « qui peut utiliser un
 * bouton grisé ». Le blocage d'Advanced Encounters le refuse en plus à tous.
 */
const mayForceBarred = (rights: TurnRights): boolean =>
  rights.usability !== 'block' && mayForce(rights);

/** Le MJ agit sur tous les combattants ; un joueur sur les siens. */
const mayAct = (combatant: CosmereCombatant, { isGM }: TurnRights) => isGM || combatant.isOwner;

export interface ButtonState {
  /** Aspect : grisé quand l'action est impossible ou déconseillée. */
  grayed: boolean;
  /** Grisé parce que le combattant n'a pas droit au tour rapide (infobulle, avertissement au clic). */
  barredBy?: NoFastTurnStatus;
  /** Le clic agit : permis par les règles, ou forcé par le réglage. */
  usable: boolean;
}

export interface TurnButtonState extends ButtonState {
  /** Commencer, puis finir, puis « tour terminé ». */
  phase: 'start' | 'end' | 'done';
}

/** Le bouton unique de tour : toujours là, actif ou grisé. */
export function turnButtonState(
  combat: CosmereCombat,
  combatant: CosmereCombatant,
  rights: TurnRights,
): TurnButtonState {
  const owner = mayAct(combatant, rights);
  if (isCurrent(combat, combatant)) return { phase: 'end', grayed: false, usable: owner };
  // Tour déjà joué : grisé, mais le réglage « forcer » permet de le reprendre.
  if (combatant.activated) {
    return { phase: 'done', grayed: true, usable: owner && combat.started && mayForce(rights) };
  }
  const allowed = canStartTurn(combat, combatant);
  const barredBy = combatant.turnSpeed === 'fast' ? noFastTurnStatus(combatant) : null;
  return {
    phase: 'start',
    grayed: !allowed || !!barredBy,
    ...(barredBy ? { barredBy } : {}),
    usable:
      owner &&
      (barredBy
        ? combat.started && mayForceBarred(rights)
        : allowed || (combat.started && mayForce(rights))),
  };
}

/**
 * Le changement de vitesse est permis tant que personne n'a commencé dans une phase postérieure à
 * celle visée (même camp, autre vitesse) ; un combattant qui a joué ne change plus.
 */
export function canToggleSpeed(combat: CosmereCombat, combatant: CosmereCombatant): boolean {
  const phase = phaseOf(combatant);
  if (phase === null || combatant.isBoss || combatant.activated) return false;
  const target = phase >= 2 ? phase - 2 : phase + 2;
  return Array.from(combat.combatants).every((other) => {
    const otherPhase = phaseOf(other);
    return otherPhase === null || !other.activated || otherPhase <= target;
  });
}

/** Le bouton de vitesse ; un boss n'en a pas (une entrée par vitesse). */
export function speedButtonState(
  combat: CosmereCombat,
  combatant: CosmereCombatant,
  rights: TurnRights,
): ButtonState | null {
  if (combatant.isBoss) return null;
  const allowed = canToggleSpeed(combat, combatant);
  // Passer en rapide : interdit sous Surprised ou Unconscious.
  const barredBy = combatant.turnSpeed === 'slow' ? noFastTurnStatus(combatant) : null;
  return {
    grayed: !allowed || !!barredBy,
    ...(barredBy ? { barredBy } : {}),
    usable:
      mayAct(combatant, rights) &&
      (barredBy ? mayForceBarred(rights) : allowed || mayForce(rights)),
  };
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

/**
 * L'entrée sur laquelle agit le HUD : celle qui joue, sinon la dernière dont le tour a commencé
 * (`activated`, dans l'ordre des phases), sinon la dernière. Comme pour un personnage, un boss garde
 * l'affichage de son tour rapide jusqu'au début de son tour lent, et celui du tour lent jusqu'au
 * début du tour suivant, même au round suivant (#94).
 */
export function turnEntry(
  combat: CosmereCombat,
  entries: CosmereCombatant[],
): CosmereCombatant | null {
  return (
    entries.find((c) => c.id === combat.combatant?.id) ??
    [...entries].reverse().find((c) => c.activated) ??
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
  /** Réservées à certains usages par un autre module (groupe à filtre d'Advanced Encounters). */
  reserved?: true;
}

/** Actions et réactions restantes, lues dans les flags d'Advanced Encounters. */
export function pipRows(combatant: CosmereCombatant): PipRow[] {
  const rows = (kind: PipRow['kind'], flag: string): PipRow[] => {
    const groups = combatant.getFlag(ENCOUNTERS_ID, flag);
    if (!Array.isArray(groups)) return [];
    return (groups as { max: number; remaining: number; name: string; filter?: string }[]).map(
      ({ max, remaining, name, filter }) => ({
        kind,
        name: name === 'base' ? null : name,
        max,
        remaining,
        ...(filter ? { reserved: true as const } : {}),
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

/** Actions ou réactions nécessaires par panneau ; les actions libres et spéciales n'en coûtent pas. */
const NEEDED: Record<string, number> = { act1: 1, act2: 2, act3: 3, reaction: 1 };

/**
 * Un seul groupe peut-il payer ? Un coût ne se partage pas entre deux groupes. Advanced Encounters répond pour
 * l'objet : lui seul connaît les filtres des groupes réservés et les coûts changés par d'autres modules. Sans objet,
 * d'après le panneau, et aucun groupe réservé ne compte.
 */
function payable(combatant: CosmereCombatant, cost: string, item?: object | null): boolean {
  if (item && combatant.canUseItem) return combatant.canUseItem(item);
  const needed = NEEDED[cost] ?? 0;
  const kind = cost === 'reaction' ? 'reaction' : 'action';
  return (
    needed === 0 ||
    pipRows(combatant).some((row) => row.kind === kind && !row.reserved && row.remaining >= needed)
  );
}

/**
 * Bouton d'action : grisé hors du tour (sauf réaction et spéciale), quand aucun groupe d'actions ou de réactions ne
 * peut payer `item`, ou qu'un état l'interdit (`forbidden`). Le clic reste permis selon le réglage « forcer ».
 * Sans combat démarré ni entrée, rien n'est grisé.
 */
export function actionButtonState(
  cost: string,
  combat: CosmereCombat | null | undefined,
  combatant: CosmereCombatant | null | undefined,
  rights: TurnRights,
  { item, forbidden = false }: { item?: object | null; forbidden?: boolean } = {},
): ButtonState {
  if (!combat?.started || !combatant) return { grayed: false, usable: true };
  if (forbidden) return { grayed: true, usable: mayForceBarred(rights) };
  const anytime = cost === 'reaction' || cost === 'special';
  const grayed = (!anytime && !isCurrent(combat, combatant)) || !payable(combatant, cost, item);
  return { grayed, usable: !grayed || mayForce(rights) };
}
