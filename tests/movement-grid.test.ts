import { describe, expect, it } from 'vitest';
import { buildModeGrid, movementModes, remainingActions } from '../src/movement/grid';
import { combatant } from './fake-combat';

/** Une colonne en une lettre par case, de bas en haut : parcourue, ouverte, potentielle, vide. */
const draw = (columns: string[][]) =>
  columns.map((column) =>
    column
      .map((cell) => ({ traveled: 'T', open: 'O', potential: 'P', empty: '.', preview: 'V' })[cell])
      .join(''),
  );

const grid = (input: Partial<Parameters<typeof buildModeGrid>[0]>) =>
  buildModeGrid({ rate: 25, traveled: 0, open: 0, actions: 0, unit: 5, ...input });

describe('prévisualisation du glissement', () => {
  it('prend d’abord le budget ouvert, après le parcouru', () => {
    const result = grid({ traveled: 10, open: 15, actions: 1, preview: 10 });

    expect(draw(result.columns)).toEqual(['TTVVO', 'PPPPP']);
    expect([result.traveled, result.open, result.potential, result.preview]).toEqual([2, 3, 5, 2]);
  });

  it('entame l’action suivante quand le budget ne suffit pas', () => {
    const result = grid({ traveled: 10, open: 5, actions: 2, preview: 20 });

    expect(draw(result.columns)).toEqual(['TTV..', 'VVVPP', 'PPPPP']);
  });

  it('se borne à ce qui existe', () => {
    expect(draw(grid({ open: 5, actions: 0, preview: 50 }).columns)).toEqual(['V....']);
  });

  it('sans glissement, rien ne change', () => {
    expect(grid({ open: 5, actions: 1 }).preview).toBe(0);
  });
});

describe('grille d’un mode', () => {
  it('montre le potentiel : une colonne par action restante, haute de la vitesse', () => {
    const result = grid({ actions: 3 });

    expect(draw(result.columns)).toEqual(['PPPPP', 'PPPPP', 'PPPPP']);
    expect([result.traveled, result.open, result.potential]).toEqual([0, 0, 15]);
  });

  it('remplit la colonne de l’action dépensée : parcouru puis ouvert', () => {
    const result = grid({ traveled: 15, open: 10, actions: 2 });

    expect(draw(result.columns)).toEqual(['TTTOO', 'PPPPP', 'PPPPP']);
    expect([result.traveled, result.open, result.potential]).toEqual([3, 2, 10]);
  });

  it('enchaîne les colonnes quand plusieurs actions de mouvement ont servi', () => {
    const result = grid({ traveled: 35, open: 15, actions: 1 });

    expect(draw(result.columns)).toEqual(['TTTTT', 'TTOOO', 'PPPPP']);
  });

  it('ne mêle pas le potentiel à un budget court (désengagement)', () => {
    const result = grid({ open: 5, actions: 2 });

    expect(draw(result.columns)).toEqual(['O....', 'PPPPP', 'PPPPP']);
  });

  it('compte entière une case entamée, et n’offre pas une case incomplète', () => {
    const result = grid({ traveled: 7.5, open: 17.5 });

    expect(draw(result.columns)).toEqual(['TTOOO']);
  });

  it('ignore les écarts de calcul', () => {
    const result = grid({ traveled: 10.000000001, open: 14.999999999 });

    expect([result.traveled, result.open]).toEqual([2, 3]);
  });

  it('suit une vitesse lente ou qui n’est pas un multiple de la case', () => {
    expect(draw(grid({ rate: 10, actions: 2 }).columns)).toEqual(['PP', 'PP']);
    expect(draw(grid({ rate: 12, actions: 1 }).columns)).toEqual(['PP']);
    expect(draw(grid({ rate: 5, traveled: 10, actions: 1 }).columns)).toEqual(['T', 'T', 'P']);
  });

  it('suit la distance d’une case de la scène', () => {
    expect(draw(grid({ rate: 9, unit: 1.5, actions: 1 }).columns)).toEqual(['PPPPPP']);
  });

  it('sans vitesse, montre le parcouru et l’ouvert sans potentiel', () => {
    const result = grid({ rate: 0, traveled: 10, open: 5, actions: 3, fallbackRate: 20 });

    expect(draw(result.columns)).toEqual(['TTO.']);
    expect(result.potential).toBe(0);
  });

  it('reste vide sans rien à montrer', () => {
    expect(grid({}).columns).toEqual([]);
    expect(grid({ rate: 0, actions: 2 }).columns).toEqual([]);
  });

  it('supporte une vitesse plus courte qu’une case', () => {
    const result = grid({ rate: 2, open: 10, actions: 2 });

    expect(draw(result.columns)).toEqual(['OO']);
    expect(result.potential).toBe(0);
  });

  it('ne tombe pas sur des valeurs absentes', () => {
    const result = grid({ rate: NaN, traveled: -5, open: NaN, unit: 0, actions: -1 });

    expect(result.columns).toEqual([]);
  });
});

describe('modes montrés', () => {
  it('garde les modes possédés, dans l’ordre du système', () => {
    expect(movementModes({ rates: { walk: 25, swim: 0, fly: 40 } })).toEqual(['walk', 'fly']);
  });

  it('ajoute ceux où l’on a bougé ou reçu un budget', () => {
    const modes = movementModes({
      rates: { walk: 25, swim: 0, fly: 0 },
      traveled: { jump: 5, swim: 0 },
      budget: { blink: 10, fly: 0, walk: 5 },
    });

    expect(modes).toEqual(['walk', 'jump', 'blink']);
  });
});

describe('actions restantes', () => {
  it('additionne les groupes d’actions, sans les réactions', () => {
    const me = combatant({
      flags: {
        actionsAvailableGroups: [
          { max: 3, remaining: 2, name: 'base' },
          { max: 1, remaining: 1, name: 'Élan' },
        ],
        reactionsAvailable: [{ max: 1, remaining: 1, name: 'base' }],
      },
    });

    expect(remainingActions(me)).toBe(3);
  });

  it('vaut zéro avant la première remise à zéro d’Advanced Encounters', () => {
    expect(remainingActions(combatant({}))).toBe(0);
  });
});
