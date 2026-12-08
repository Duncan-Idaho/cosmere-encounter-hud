import { describe, expect, it } from 'vitest';
import { actionRows } from '../src/combat/turn';
import { combatant } from './fake-combat';

const group = (remaining: number, max: number, name = 'base') => ({ remaining, max, name });

describe('actions restantes (haut de la colonne de gauche)', () => {
  it('range la base et sa réaction sur la première ligne, les glyphes consommés d’abord', () => {
    const me = combatant({
      flags: {
        actionsAvailableGroups: [group(2, 3)],
        reactionsAvailable: [group(0, 1)],
      },
    });

    expect(actionRows(me)).toEqual([
      { name: null, actions: [true, false, false], reactions: [true] },
    ]);
  });

  it('donne une ligne nommée à chaque groupe supplémentaire, d’actions ou de réactions', () => {
    const me = combatant({
      flags: {
        actionsAvailableGroups: [group(2, 2), group(1, 1, 'Élan')],
        reactionsAvailable: [group(1, 1), group(0, 1, 'Garde'), group(1, 1, 'Élan')],
      },
    });

    expect(actionRows(me)).toEqual([
      { name: null, actions: [false, false], reactions: [false] },
      { name: 'Élan', actions: [false], reactions: [false] },
      { name: 'Garde', actions: [], reactions: [true] },
    ]);
  });

  it('borne le restant aux bornes du groupe', () => {
    const me = combatant({
      flags: { actionsAvailableGroups: [group(5, 2), group(-1, 1, 'x')] },
    });

    expect(actionRows(me).map((row) => row.actions)).toEqual([[false, false], [true]]);
  });

  it('ne montre rien sans les flags d’Advanced Encounters', () => {
    expect(actionRows(combatant({}))).toEqual([]);
  });
});
