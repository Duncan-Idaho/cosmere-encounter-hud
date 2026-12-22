// Ce que les bancs supposent des copies et des versions, contrôlé sans Foundry.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORK_VERSION } from './e2e/packages';

const read = (file: string) => readFileSync(`tests/e2e/${file}`, 'utf8');

describe('bancs', () => {
  it('le module d’essai charge le repos.mjs du kit, tel quel', () => {
    expect(read('quench-module/repos.mjs')).toBe(read('kit/repos.mjs'));
  });

  it('le banc et le lanceur visent la même release du fork d’Advanced Encounters', () => {
    const { references } = JSON.parse(read('lanceur/manifeste.json')) as {
      references: { id: string; versions: Record<string, { tag: string } | null> }[];
    };
    const fork = references.find(({ id }) => id === 'cosmere-advanced-encounters-fork');
    expect(fork?.versions['13']?.tag).toBe(`release-${FORK_VERSION}`);
  });
});
