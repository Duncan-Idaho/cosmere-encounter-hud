import { describe, expect, it } from 'vitest';
import { hasActionPack } from '../src/actions/pack';
import type { CosmereActionActor } from '../src/types/cosmere';

/** Les actions communes aux deux packs du système, hors attaque à mains nues. */
const COMMON = [
  'aid',
  'avoid_danger',
  'brace',
  'disengage',
  'dodge',
  'grapple',
  'shove',
  'recover',
];

const actor = (actions: string[], items: string[] = []) =>
  ({
    actions: actions.map((id) => ({ system: { id } })),
    items: items.map((id) => ({ system: { id } })),
  }) as unknown as CosmereActionActor;

describe('hasActionPack', () => {
  it('reconnaît un pack à ses actions', () => {
    expect(hasActionPack(actor([...COMMON, 'move']))).toBe(true);
  });

  it('ne se contente pas d’une partie des actions', () => {
    expect(hasActionPack(actor(['move', 'strike']))).toBe(false);
    expect(hasActionPack(actor(COMMON.filter((id) => id !== 'dodge')))).toBe(false);
  });

  it('reconnaît un pack resté dans les objets', () => {
    expect(hasActionPack(actor([], ['common-actions-pack']))).toBe(true);
    expect(hasActionPack(actor([], ['basic-actions-pack']))).toBe(true);
    expect(hasActionPack(actor([], ['sac']))).toBe(false);
  });
});
