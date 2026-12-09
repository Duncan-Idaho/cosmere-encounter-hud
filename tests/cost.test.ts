import { describe, expect, it } from 'vitest';
import { ACTION_COSTS, actionCost, COST_GLYPHS, groupActionsByCost } from '../src/actions/cost';
import { fakeAction } from './fake-action';

describe('actionCost : choix du panneau', () => {
  it.each([
    ['act', 1, 'act1'],
    ['act', 2, 'act2'],
    ['act', 3, 'act3'],
    ['act', null, 'act1'],
    ['act', 0, 'act1'],
    ['fre', null, 'free'],
    ['rea', null, 'reaction'],
    ['spe', null, 'special'],
    ['none', null, null],
    [null, null, null],
  ] as const)('coût %s %s : %s', (type, value, expected) => {
    expect(actionCost(fakeAction({ cost: { type, value } }))).toBe(expected);
  });
});

describe('groupActionsByCost : tri par coût', () => {
  it('range par coût, dans l’ordre des panneaux, puis par nom', () => {
    const groups = groupActionsByCost([
      fakeAction({ name: 'Saisir', cost: { type: 'act', value: 2 } }),
      fakeAction({ name: 'Interagir' }),
      fakeAction({ name: 'Esquiver', cost: { type: 'rea', value: null } }),
      fakeAction({ name: 'Abri' }),
      fakeAction({ name: 'Passif', cost: { type: 'none', value: null } }),
    ]);

    expect(Object.keys(groups)).toEqual([...ACTION_COSTS]);
    expect(ACTION_COSTS).toEqual(['act1', 'act2', 'act3', 'free', 'reaction', 'special']);
    expect(groups.act1.map((a) => a.name)).toEqual(['Abri', 'Interagir']);
    expect(groups.act2.map((a) => a.name)).toEqual(['Saisir']);
    expect(groups.reaction.map((a) => a.name)).toEqual(['Esquiver']);
    expect(groups.act3).toEqual([]);
    expect(Object.values(groups).flat()).toHaveLength(4);
  });

  it('écarte les frappes des armes', () => {
    const groups = groupActionsByCost([fakeAction({ isStrikeAction: true })]);

    expect(Object.values(groups).flat()).toEqual([]);
  });

  it.each(['unarmed-attack', 'unarmed'])(
    'écarte l’attaque à mains nues « %s », montrée par le panneau de frappe',
    (id) => {
      const unarmed = fakeAction({ system: { id } });

      expect(Object.values(groupActionsByCost([unarmed])).flat()).toEqual([]);
    },
  );

  it('écarte les actions d’un objet à équiper et non équipé, comme la fiche', () => {
    const actions = [
      fakeAction({ name: 'Rangée', parent: { hasUsableActions: false, documentName: 'Item' } }),
      fakeAction({ name: 'Portée', parent: { hasUsableActions: true, documentName: 'Item' } }),
      fakeAction({ name: 'Propre', parent: { documentName: 'Actor' } }),
    ];

    expect(groupActionsByCost(actions).act1.map((a) => a.name)).toEqual(['Portée', 'Propre']);
  });
});

describe('glyphes de coût (police Cosmere Dingbats)', () => {
  it('donne un glyphe distinct à chaque panneau', () => {
    expect(ACTION_COSTS.map((cost) => COST_GLYPHS[cost])).toEqual(['1', '2', '3', '0', 'r', '*']);
  });
});
