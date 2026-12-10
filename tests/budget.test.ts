import { describe, expect, it } from 'vitest';
import { budgetGrew, restoreAfterUndo } from '../src/movement/budget';

const state = (walk: number, fly = 0) => ({ budget: { walk, fly, swim: 0 } });

describe('budget de déplacement', () => {
  it('voit une ouverture dans un mode, pas une diminution', () => {
    expect(budgetGrew({ walk: 0 }, { walk: 25 })).toBe(true);
    expect(budgetGrew({ walk: 25 }, { walk: 15 })).toBe(false);
    expect(budgetGrew({ walk: 5 }, { walk: 5, fly: 0 })).toBe(false);
  });

  it('rend le coût dans le mode du déplacement annulé', () => {
    const restored = restoreAfterUndo(state(15, 30), [
      { id: 'a', mode: 'walk', distance: 10 },
      { id: 'b', mode: 'fly', distance: 20 },
    ]);
    expect(restored?.budget).toEqual({ walk: 25, fly: 50, swim: 0 });
  });

  it('remet le budget et les actions d’avant pour un déplacement qui avait ouvert une action', () => {
    const before = {
      budget: { walk: 3 },
      actionsUsed: [],
      actionsAvailableGroups: [{ max: 3, remaining: 3 }],
    };
    const restored = restoreAfterUndo(
      { budget: { walk: 18 }, actionsUsed: [{ name: 'Move' }], actionsAvailableGroups: [] },
      [{ id: 'a', mode: 'walk', distance: 10, before }],
    );
    expect(restored).toEqual(before);
  });

  it('annule plusieurs déplacements, du dernier au premier', () => {
    const before = { budget: { walk: 0 }, actionsUsed: [], actionsAvailableGroups: ['avant'] };
    const restored = restoreAfterUndo(
      { budget: { walk: 5 }, actionsUsed: ['Move'], actionsAvailableGroups: ['après'] },
      [
        { id: 'a', mode: 'walk', distance: 20, before },
        { id: 'b', mode: 'walk', distance: 5 },
      ],
    );
    expect(restored).toEqual(before);
  });

  it('ne rend rien sans déplacement annulé', () => {
    expect(restoreAfterUndo(state(5), [])).toBeNull();
  });
});
