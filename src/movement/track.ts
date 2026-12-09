/**
 * Tient le flag de parcours sur le combattant (F31). Un déplacement est noté par le client qui l'a
 * fait, pendant le tour du combattant seulement ; un retour arrière le retire à tout moment. Le MJ actif
 * remet à zéro au début du tour du combattant et au changement de round, comme Advanced Encounters pour
 * les actions : après la fin du tour, le parcours reste affiché à côté des pastilles.
 */
import { MODULE_ID, SYSTEM_ID } from '../constants';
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

export function watchTravel(): void {
  const hooks = Hooks as unknown as {
    on(name: string, callback: (...args: never[]) => void): void;
  };
  const combats = () => game.combats as unknown as Iterable<TrackedCombat>;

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
          if (options.isUndo) {
            writeTravel(combatant, (travel) => pruneTravel(travel, history));
          } else if (movementId && combat.combatant?.id === combatant.id) {
            writeTravel(combatant, (travel) => recordTravel(travel, history, movementId));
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
}
