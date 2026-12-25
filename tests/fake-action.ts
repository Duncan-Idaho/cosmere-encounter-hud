import { vi } from 'vitest';
import type { CosmereAction } from '../src/types/cosmere';

interface Options {
  name?: string;
  cost?: { type: string | null; value: number | null };
  isStrikeAction?: boolean;
  parent?: object;
  system?: object;
  uuid?: string;
}

/** Doublure d'une action du système, avec ce que le module en lit. */
export function fakeAction({
  name = 'Action',
  cost = { type: 'act', value: 1 },
  isStrikeAction = false,
  parent = { documentName: 'Actor' },
  system = {},
  uuid = `Item.${name}`,
}: Options = {}): CosmereAction {
  return {
    id: name,
    name,
    img: `${name}.webp`,
    uuid,
    isStrikeAction,
    parent,
    system: { activation: { type: 'utility', cost }, ...system },
    use: vi.fn().mockResolvedValue(null),
  } as unknown as CosmereAction;
}
