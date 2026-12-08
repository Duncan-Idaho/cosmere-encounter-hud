import { describe, expect, it } from 'vitest';
import { pruneTravel, readTravel, recordTravel, travelByMode } from '../src/movement/travel';

const step = (movementId: string, cost: number | null, action = 'walk') => ({
  movementId,
  cost,
  action,
});

describe('parcours depuis l’historique du jeton', () => {
  it('ajoute le déplacement demandé, par mode', () => {
    const history = [step('a', 0), step('a', 5), step('b', 5), step('b', 10), step('b', 5, 'fly')];

    const travel = recordTravel([], history, 'b');

    expect(travel).toEqual([
      { id: 'b', mode: 'walk', distance: 15 },
      { id: 'b', mode: 'fly', distance: 5 },
    ]);
  });

  it('garde les précédents, même après la purge de l’historique par Foundry', () => {
    const before = [{ id: 'a', mode: 'walk', distance: 10 }];

    const travel = recordTravel(before, [step('b', 5)], 'b');

    expect(travelByMode(travel)).toEqual({ walk: 15 });
  });

  it('ne compte pas deux fois un déplacement relu', () => {
    const history = [step('a', 5)];

    expect(recordTravel(recordTravel([], history, 'a'), history, 'a')).toHaveLength(1);
  });

  it('écarte les coûts nuls, absents ou infinis (téléportation du MJ)', () => {
    const history = [step('a', 0, 'displace'), step('a', null), step('a', Infinity)];

    expect(recordTravel([], history, 'a')).toEqual([]);
  });

  it('retire au retour arrière ce qui a quitté l’historique', () => {
    const travel = [
      { id: 'a', mode: 'walk', distance: 10 },
      { id: 'b', mode: 'walk', distance: 5 },
      { id: 'b', mode: 'fly', distance: 5 },
    ];

    expect(pruneTravel(travel, [step('a', 10)])).toEqual([{ id: 'a', mode: 'walk', distance: 10 }]);
    expect(pruneTravel(travel, [])).toEqual([]);
  });

  it('lit le flag sans tomber sur une valeur inattendue', () => {
    expect(readTravel(undefined)).toEqual([]);
    expect(readTravel({})).toEqual([]);
    expect(readTravel([null, { id: 'a', mode: 'walk', distance: 5 }, { id: 'b' }])).toEqual([
      { id: 'a', mode: 'walk', distance: 5 },
    ]);
  });
});
