import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeCondition, conditionLevel } from '../src/conditions/levels';
import type { ConditionActor, ConditionEffect } from '../src/conditions/levels';
import { fakeCes, modulesWith, type FakeCes } from './fake-ces';

const STATUSES = {
  exhausted: { label: 'X', stackable: true, stacksDisplayTransform: (n: number) => (-n).toFixed() },
  focused: { label: 'F' },
};

function effect(status: string, stacks: number, isCondition = true): ConditionEffect {
  return { statuses: new Set([status]), stacks, isCondition, uuid: `Effect.${status}` };
}

function actor(effects: ConditionEffect[]): ConditionActor {
  return {
    statuses: new Set(effects.flatMap((e) => [...e.statuses])),
    appliedEffects: effects,
    toggleStatusEffect: vi.fn(async () => true),
  };
}

let ces: FakeCes;
const warn = vi.fn();

beforeEach(() => {
  ces = fakeCes();
  warn.mockClear();
  vi.stubGlobal('CONFIG', { COSMERE: { statuses: STATUSES } });
  vi.stubGlobal('game', { modules: modulesWith(ces), i18n: { localize: (key: string) => key } });
  vi.stubGlobal('ui', { notifications: { warn } });
});
afterEach(() => vi.unstubAllGlobals());

describe('niveau d’un état', () => {
  it('est nul pour un état qui ne se cumule pas', () => {
    expect(conditionLevel(actor([effect('focused', 1)]), 'focused')).toBeNull();
  });

  it('est nul pour un état cumulable absent', () => {
    expect(conditionLevel(actor([]), 'exhausted')).toBeNull();
  });

  it('additionne les cumuls de tous les effets, et s’affiche comme la fiche', () => {
    const level = conditionLevel(
      actor([effect('exhausted', 2), effect('exhausted', 1, false)]),
      'exhausted',
    );
    // Argon compare la valeur à 0 et l'écrit dans la pastille.
    expect(Number(level!.value)).toBe(3);
    expect(level!.value > 0).toBe(true);
    expect(`${level!.value}`).toBe('-3');
  });

  it('se lit sans transformation quand le système n’en donne pas', () => {
    vi.stubGlobal('CONFIG', { COSMERE: { statuses: { exhausted: { stackable: true } } } });
    expect(`${conditionLevel(actor([effect('exhausted', 2)]), 'exhausted')!.value}`).toBe('2');
  });
});

describe('changement d’un état', () => {
  it('pose ou retire un état simple d’un clic', async () => {
    const target = actor([]);
    await changeCondition(target, 'focused', 1);
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('focused', { overlay: false });
  });

  it('pose un état simple en grande icône au clic droit, comme la palette du jeton', async () => {
    const target = actor([]);
    await changeCondition(target, 'focused', -1);
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('focused', { overlay: true });
  });

  it('laisse au socle un état à valeur, et ne le pose pas lui-même', async () => {
    ces.states.manage.mockResolvedValue(true);
    const target = actor([]);
    await changeCondition(target, 'afflicted', 1);
    expect(ces.states.manage).toHaveBeenLastCalledWith(target, 'afflicted', { overlay: false });
    await changeCondition(target, 'afflicted', -1);
    expect(ces.states.manage).toHaveBeenLastCalledWith(target, 'afflicted', { overlay: true });
    expect(target.toggleStatusEffect).not.toHaveBeenCalled();
  });

  it('pose un état cumulable absent par le socle, au premier niveau', async () => {
    const target = actor([]);
    await changeCondition(target, 'exhausted', 1);
    expect(ces.states.apply).toHaveBeenCalledWith(target, 'exhausted', { levels: 1 });
    expect(target.toggleStatusEffect).not.toHaveBeenCalled();
  });

  it('monte et descend d’un niveau par le socle', async () => {
    const target = actor([effect('exhausted', 2)]);
    await changeCondition(target, 'exhausted', 1);
    expect(ces.states.apply).toHaveBeenCalledWith(target, 'exhausted', { levels: 1 });
    await changeCondition(target, 'exhausted', -1);
    expect(ces.states.remove).toHaveBeenCalledWith(target, 'Effect.exhausted', { levels: 1 });
  });

  it('ne touche pas un cumul venu d’un autre effet (talent, objet)', async () => {
    const target = actor([effect('exhausted', 2, false)]);
    await changeCondition(target, 'exhausted', -1);
    expect(ces.states.remove).not.toHaveBeenCalled();
  });

  it.each(['noGM', 'immune'] as const)('dit au joueur un refus : %s', async (refused) => {
    ces.states.apply.mockResolvedValue({ ok: false, refused } as never);
    await changeCondition(actor([]), 'exhausted', 1);
    expect(warn).toHaveBeenCalledWith(`cosmere-encounter-hud.warning.${refused}`);
  });
});
