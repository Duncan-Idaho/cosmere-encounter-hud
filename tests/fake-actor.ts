import { vi } from 'vitest';
import type { CosmereActor, CosmereItem, CosmereResource } from '../src/types/cosmere';

export const INJURY_TYPES = {
  shallow_injury: { label: 'Blessure légère' },
  permanent_injury: { label: 'Blessure permanente' },
  death: { label: 'Mort' },
};

/** Traduction de doublure : la clé, suivie des données s'il y en a. */
export const i18n = {
  localize: (key: string) => key,
  format: (key: string, data: object) => `${key}${JSON.stringify(data)}`,
};

export const resource = (value: number, max: number): CosmereResource => ({
  value,
  max: { value: max },
});

export const path = (name: string): CosmereItem => ({
  id: name,
  name,
  img: `${name}.svg`,
  type: 'path',
  system: {},
});

export const injury = (
  id: string,
  name: string,
  type: string,
  remaining: number | null,
): CosmereItem => ({
  id,
  name,
  img: `${id}.svg`,
  type: 'injury',
  system: { type, duration: { remaining } },
});

export function fakeActor(
  options: {
    type?: string;
    resources?: CosmereActor['system']['resources'];
    items?: CosmereItem[];
  } = {},
) {
  return {
    uuid: 'Actor.demo',
    type: options.type ?? 'character',
    items: options.items ?? [],
    system: {
      resources: options.resources ?? { hea: resource(10, 10), foc: resource(2, 2) },
    },
    shortRest: vi.fn(async () => {}),
    longRest: vi.fn(async () => {}),
  } satisfies CosmereActor;
}
