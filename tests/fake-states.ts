import { vi } from 'vitest';

interface Combatant {
  actor: { statuses?: Set<string>; system?: unknown } | null;
}

interface Options {
  /** Le réglage « Conditions apply to combatant actions and movement ». */
  enabled?: boolean;
  started?: boolean;
  /** Le `system.id` permis sous Unconscious. */
  allowed?: string;
  speeds?: Record<string, number | null>;
}

/** Doublure des fonctions des états du fork d'Advanced Encounters (1.3.1.19) : réponses simples, pas ses règles. */
export function fakeStates({ enabled = true, started = true, allowed, speeds = {} }: Options = {}) {
  return {
    getForbiddingStatus: vi.fn(
      (actor: { statuses?: Set<string> }, item?: { system: { id?: string } } | null) =>
        enabled && actor.statuses?.has('unconscious') && (!allowed || item?.system.id !== allowed)
          ? 'unconscious'
          : null,
    ),
    canStandUp: vi.fn(
      ({ actor }: Combatant) =>
        enabled &&
        started &&
        !!actor?.statuses?.has('prone') &&
        !['restrained', 'immobilized', 'unconscious'].some((id) => actor.statuses!.has(id)),
    ),
    standUp: vi.fn(async () => true),
    getSpeed: vi.fn((_: Combatant, mode: string) => speeds[mode] ?? null),
  };
}
