import { vi } from 'vitest';
import type { CosmereActorType, CosmereCombat, CosmereCombatant } from '../src/types/cosmere';

interface CombatantOptions {
  id?: string;
  type?: CosmereActorType | null;
  turnSpeed?: 'fast' | 'slow';
  activated?: boolean;
  isBoss?: boolean;
  isDefeated?: boolean;
  hidden?: boolean;
  isOwner?: boolean;
  actorId?: string;
  tokenId?: string;
  /** Flags d'Advanced Encounters. */
  flags?: Record<string, unknown>;
  /** États de l'acteur. */
  statuses?: string[];
}

let nextId = 0;

/** Doublure d'un combattant d'Advanced Encounters. */
export function combatant({
  type = 'character',
  flags = {},
  statuses = [],
  ...options
}: CombatantOptions) {
  return {
    id: `c${nextId++}`,
    actorId: 'a',
    tokenId: 't',
    turnSpeed: 'slow' as 'fast' | 'slow',
    activated: false,
    isBoss: false,
    isDefeated: false,
    hidden: false,
    isOwner: true,
    ...options,
    actor: type ? { type, statuses: new Set(statuses) } : null,
    getFlag: (scope: string, key: string) =>
      scope === 'cosmere-advanced-encounters' ? flags[key] : undefined,
    toggleTurnSpeed: vi.fn(async () => {}),
    markActivated: vi.fn(async () => {}),
  } satisfies CosmereCombatant;
}

export function combat(
  combatants: CosmereCombatant[],
  { started = true, turn = null }: { started?: boolean; turn?: number | null } = {},
) {
  return {
    started,
    turn,
    combatant: turn === null ? undefined : combatants[turn],
    combatants,
    setCurrentTurnFromCombatant: vi.fn(async () => {}),
    nextTurn: vi.fn(async () => {}),
  } satisfies CosmereCombat;
}
