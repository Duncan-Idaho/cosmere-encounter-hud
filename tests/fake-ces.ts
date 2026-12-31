import { vi } from 'vitest';
import type { MovementMode, SpeedAnswer } from '../src/types/enhanced-system';

interface Actor {
  statuses?: Set<string>;
}

interface Options {
  /** Le `system.id` permis sous Unconscious. */
  allowed?: string;
  speed?: Partial<Record<MovementMode, Partial<SpeedAnswer>>>;
  mode?: 'manual' | 'auto';
  stance?: string | null;
}

const NO_FAST_TURN = ['surprised', 'unconscious'];

/** Les noms d'états que Foundry connaît, pour les doublures de `CONFIG.statusEffects`. */
export const STATUS_EFFECTS = NO_FAST_TURN.map((id) => ({ id, name: `${id}-nom` }));

/** Doublure de l'API du socle : réponses simples, pas ses règles. */
export function fakeCes({ allowed, speed = {}, mode = 'manual', stance = null }: Options = {}) {
  return {
    stance: vi.fn((): string | null => stance),
    data: vi.fn((actor: Actor) => {
      const barring = NO_FAST_TURN.filter((id) => actor.statuses?.has(id));
      const answer = (name: MovementMode): SpeedAnswer => ({
        value: 0,
        system: 0,
        movement: 'normal',
        modifiers: [],
        ...speed[name],
      });
      return {
        speed: { walk: answer('walk'), swim: answer('swim'), fly: answer('fly') },
        actions: {
          fastTurn: !barring.length,
          modifiers: barring.map((status) => ({
            source: { uuid: `Effect.${status}`, label: status, status },
            label: status,
          })),
        },
      };
    }),
    usable: vi.fn((actor: Actor, item: { uuid?: string; system: { id?: string } }) => {
      if (actor.statuses?.has('unconscious') && (!allowed || item.system.id !== allowed)) {
        return { allowed: false, by: { source: { uuid: 'Effect.x', label: 'U' }, label: 'U' } };
      }
      // « Se relever » exige d'être à terre : l'action est sa propre source.
      if (item.system.id === 'ces-stand-up' && !actor.statuses?.has('prone')) {
        return { allowed: false, by: { source: { uuid: item.uuid!, label: 'S' }, label: 'S' } };
      }
      return { allowed: true, by: null };
    }),
    states: {
      definitions: Object.fromEntries(
        NO_FAST_TURN.map((id) => [id, { changes: { actions: [{ fastTurn: false as const }] } }]),
      ),
      has: vi.fn((actor: Actor, status: string) => !!actor.statuses?.has(status)),
      apply: vi.fn(async () => ({ ok: true as const })),
      remove: vi.fn(async () => ({ ok: true as const })),
      manage: vi.fn(async () => false),
    },
    rules: { mode: vi.fn(() => mode), run: vi.fn(async () => null) },
  };
}

export type FakeCes = ReturnType<typeof fakeCes>;

/** `game.modules` où le socle est actif, avec, au besoin, d'autres modules. */
export const modulesWith = (
  ces: FakeCes,
  other: (id: string) => object | undefined = () => undefined,
) => ({
  get: (id: string) => (id === 'cosmere-enhanced-system' ? { active: true, api: ces } : other(id)),
});
