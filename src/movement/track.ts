/**
 * Tient le flag de parcours sur le combattant (F31). Un déplacement est noté par le client qui l'a
 * fait, pendant le tour du combattant seulement ; un retour arrière le retire à tout moment. Le MJ actif
 * remet à zéro au début du tour du combattant et au changement de round, comme Advanced Encounters pour
 * les actions : après la fin du tour, le parcours reste affiché à côté des pastilles.
 */
import { ENCOUNTERS_ID, MODULE_ID, SYSTEM_ID } from '../constants';
import {
  actionSpent,
  budgetGrew,
  cloneState,
  OPENING_WINDOW,
  restoreAfterUndo,
  type Budget,
  type BudgetState,
} from './budget';
import {
  pruneTravel,
  readTravel,
  recordTravel,
  type HistoryWaypoint,
  type TravelStep,
} from './travel';

export const TRAVEL_FLAG = 'travel';

interface TrackedCombatant {
  id: string | null;
  tokenId: string | null;
  sceneId: string | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
  update?(changes: object): Promise<unknown>;
}

interface TrackedCombat {
  started: boolean;
  combatant?: TrackedCombatant | null;
  combatants: Iterable<TrackedCombatant>;
}

interface MovedToken {
  id: string | null;
  parent: { id: string | null } | null;
  movementHistory: HistoryWaypoint[];
}

/** Les écritures d'un combattant se suivent : chacune lit le flag laissé par la précédente. */
const queues = new Map<string, Promise<unknown>>();

function writeTravel(
  combatant: TrackedCombatant,
  change: (travel: TravelStep[]) => TravelStep[],
): void {
  const key = combatant.id ?? '';
  const next = (queues.get(key) ?? Promise.resolve())
    .then(async () => {
      const before = readTravel(combatant.getFlag(MODULE_ID, TRAVEL_FLAG));
      const after = change(before);
      if (JSON.stringify(after) !== JSON.stringify(before)) {
        await combatant.setFlag(MODULE_ID, TRAVEL_FLAG, after);
      }
    })
    .catch((error: unknown) => console.error(`${MODULE_ID} | parcours`, error));
  queues.set(key, next);
}

const BUDGET_FLAG = 'remainingMovementFromLastAction';

/** Le budget et les actions d'Advanced Encounters, tels que le combattant les porte. */
function readState(combatant: TrackedCombatant): BudgetState {
  const flag = (key: string) => combatant.getFlag(ENCOUNTERS_ID, key);
  return cloneState({
    budget: (flag(BUDGET_FLAG) ?? {}) as Budget,
    actionsUsed: flag('actionsUsed'),
    actionsAvailableGroups: flag('actionsAvailableGroups'),
  });
}

/** Au retour arrière d'un déplacement du tour : rend le budget (et l'action ouverte) consommés. */
async function refundBudget(combatant: TrackedCombatant, removed: TravelStep[]): Promise<void> {
  const restored = restoreAfterUndo(readState(combatant), removed);
  if (!restored || !combatant.update) return;
  const changes: Record<string, unknown> = { [BUDGET_FLAG]: restored.budget };
  if (removed.some((step) => step.before)) {
    changes.actionsUsed = restored.actionsUsed;
    changes.actionsAvailableGroups = restored.actionsAvailableGroups;
  }
  await combatant.update({ flags: { [ENCOUNTERS_ID]: changes } });
}

export function watchTravel(): void {
  const hooks = Hooks as unknown as {
    on(name: string, callback: (...args: never[]) => void): void;
  };
  const combats = () => (game.combats ?? []) as unknown as Iterable<TrackedCombat>;
  // Le dernier état connu de chaque combattant, et la dernière ouverture de budget par Advanced
  // Encounters (état d'avant, instant) : son déplacement suit de peu, il ne couvre qu'un déplacement.
  const known = new Map<string, BudgetState>();
  const opened = new Map<string, { before: BudgetState; at: number }>();
  // La dernière action dépensée (état d'avant, instant) : depuis la 2.0.3, le fork l'écrit avant le
  // budget qu'elle ouvre.
  const spent = new Map<string, { before: BudgetState; at: number }>();
  const recent = <T extends { at: number }>(entry: T | undefined): T | undefined =>
    entry && Date.now() - entry.at < OPENING_WINDOW ? entry : undefined;
  for (const combat of combats()) {
    for (const combatant of combat.combatants) {
      if (combatant.id) known.set(combatant.id, readState(combatant));
    }
  }

  hooks.on(
    'updateToken',
    (token: MovedToken, changes: object, options: { isUndo?: boolean }, userId: string) => {
      if (userId !== game.user!.id || !('_movementHistory' in changes)) return;
      const history = [...token.movementHistory];
      const movementId = history.at(-1)?.movementId;
      for (const combat of combats()) {
        if (!combat.started) continue;
        for (const combatant of combat.combatants) {
          if (combatant.tokenId !== token.id || combatant.sceneId !== token.parent?.id) continue;
          const ownTurn = combat.combatant?.id === combatant.id;
          if (options.isUndo) {
            let removed: TravelStep[] = [];
            writeTravel(combatant, (travel) => {
              const kept = pruneTravel(travel, history);
              removed = travel.filter((step) => !kept.includes(step));
              return kept;
            });
            if (ownTurn) {
              const queued = queues.get(combatant.id ?? '') ?? Promise.resolve();
              void queued
                .then(() => refundBudget(combatant, removed))
                // Le budget rendu n'est pas une ouverture par Advanced Encounters.
                .then(() => combatant.id && opened.delete(combatant.id))
                .catch((error: unknown) => console.error(`${MODULE_ID} | budget`, error));
            }
          } else if (movementId && ownTurn) {
            const opening = combatant.id ? opened.get(combatant.id) : undefined;
            if (combatant.id) opened.delete(combatant.id);
            const before = recent(opening)?.before;
            writeTravel(combatant, (travel) => recordTravel(travel, history, movementId, before));
          }
        }
      }
    },
  );

  hooks.on('updateCombat', (combat: TrackedCombat, changes: { round?: number; turn?: number }) => {
    const users = game.users as unknown as { activeGM?: { isSelf: boolean } | null };
    if (!users.activeGM?.isSelf) return;
    let reset: TrackedCombatant[] = [];
    if ('round' in changes) reset = Array.from(combat.combatants);
    else if (typeof changes.turn === 'number' && combat.combatant) reset = [combat.combatant];
    for (const combatant of reset) writeTravel(combatant, () => []);
  });

  // « Unturn » du suivi d'Advanced Encounters : il ne fait que repasser `activated` à faux, sans
  // changer de tour. Le tour est repris, le parcours repart de zéro.
  hooks.on(
    'updateCombatant',
    (combatant: TrackedCombatant, changes: { flags?: Record<string, { activated?: boolean }> }) => {
      const users = game.users as unknown as { activeGM?: { isSelf: boolean } | null };
      if (!users.activeGM?.isSelf || changes.flags?.[SYSTEM_ID]?.activated !== false) return;
      writeTravel(combatant, () => []);
    },
  );

  hooks.on('createCombatant', (combatant: TrackedCombatant) => {
    if (combatant.id) known.set(combatant.id, readState(combatant));
  });

  // Advanced Encounters ouvre du budget en consommant une action quand le déplacement dépasse le
  // budget : on retient l'état d'avant, pour le rendre si ce déplacement est annulé.
  hooks.on('updateCombatant', (combatant: TrackedCombatant) => {
    if (!combatant.id) return;
    const before = known.get(combatant.id);
    const after = readState(combatant);
    known.set(combatant.id, after);
    if (!before) return;
    if (actionSpent(before, after)) spent.set(combatant.id, { before, at: Date.now() });
    if (budgetGrew(before.budget, after.budget)) {
      const earlier = recent(opened.get(combatant.id));
      const paid = recent(spent.get(combatant.id));
      spent.delete(combatant.id);
      opened.set(combatant.id, {
        before: earlier?.before ?? paid?.before ?? before,
        at: Date.now(),
      });
    }
  });
}
