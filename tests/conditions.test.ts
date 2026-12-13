import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeCondition, conditionLevel } from '../src/conditions/levels';
import type { ConditionActor, ConditionEffect } from '../src/conditions/levels';

const STATUSES = {
  exhausted: { label: 'X', stackable: true, stacksDisplayTransform: (n: number) => (-n).toFixed() },
  focused: { label: 'F' },
};

function effect(status: string, stacks: number, isCondition = true): ConditionEffect {
  const e: ConditionEffect = {
    statuses: new Set([status]),
    stacks,
    isCondition,
    update: vi.fn(async (data: { system: { stacks: number } }) => {
      e.stacks = data.system.stacks;
    }),
  };
  return e;
}

function actor(effects: ConditionEffect[]): ConditionActor {
  return {
    statuses: new Set(effects.flatMap((e) => [...e.statuses])),
    appliedEffects: effects,
    toggleStatusEffect: vi.fn(async () => true),
  };
}

beforeEach(() => vi.stubGlobal('CONFIG', { COSMERE: { statuses: STATUSES } }));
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
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('focused');
  });

  it('ignore le clic droit sur un état simple, comme la fiche', async () => {
    const target = actor([effect('focused', 1)]);
    await changeCondition(target, 'focused', -1);
    expect(target.toggleStatusEffect).not.toHaveBeenCalled();
  });

  it('pose un état cumulable absent, au premier niveau', async () => {
    const target = actor([]);
    await changeCondition(target, 'exhausted', 1);
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('exhausted');
  });

  it('monte et descend le cumul de l’effet de l’état', async () => {
    const own = effect('exhausted', 2);
    const target = actor([own]);
    await changeCondition(target, 'exhausted', 1);
    expect(own.update).toHaveBeenCalledWith({ system: { stacks: 3 } });
    await changeCondition(target, 'exhausted', -1);
    expect(own.update).toHaveBeenLastCalledWith({ system: { stacks: 2 } });
    expect(target.toggleStatusEffect).not.toHaveBeenCalled();
  });

  it('retire l’état quand le cumul tombe à zéro', async () => {
    const own = effect('exhausted', 1);
    const target = actor([own]);
    await changeCondition(target, 'exhausted', -1);
    expect(own.update).not.toHaveBeenCalled();
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('exhausted');
  });

  it('ne touche pas un cumul venu d’un autre effet (talent, objet)', async () => {
    const other = effect('exhausted', 2, false);
    const target = actor([other]);
    await changeCondition(target, 'exhausted', 1);
    expect(other.update).not.toHaveBeenCalled();
    expect(target.toggleStatusEffect).toHaveBeenCalledWith('exhausted');
  });
});
