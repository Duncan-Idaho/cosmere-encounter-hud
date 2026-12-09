import { describe, expect, it } from 'vitest';
import {
  allocateColumns,
  barLimit,
  LARGE_SIZE,
  PANEL_PADDING,
  panelPlan,
  panelsWidth,
  SMALL_SIZE,
  strikesWidth,
} from '../src/layout/bar';

describe('boutons carrés', () => {
  it('le grand bouton fait 2,5 fois le petit', () => {
    expect(LARGE_SIZE).toBe(SMALL_SIZE * 2.5);
  });
});

describe('panelPlan', () => {
  it('range deux petits boutons par colonne quand tout tient', () => {
    expect(panelPlan('act1', 4, 2)).toEqual({
      columns: 2,
      perColumn: 2,
      size: 'small',
      shown: 4,
      hidden: 0,
    });
    // Impair : le dernier reste petit, un vide dans la colonne.
    expect(panelPlan('act2', 5, 9)).toEqual({
      columns: 3,
      perColumn: 2,
      size: 'small',
      shown: 5,
      hidden: 0,
    });
  });

  it('finit par un +N qui prend la dernière place', () => {
    expect(panelPlan('act1', 14, 3)).toEqual({
      columns: 3,
      perColumn: 2,
      size: 'small',
      shown: 5,
      hidden: 9,
    });
    expect(panelPlan('reaction', 3, 1)).toEqual({
      columns: 1,
      perColumn: 2,
      size: 'small',
      shown: 1,
      hidden: 2,
    });
  });

  it('garde les actions à 3 actions en grands boutons, un par colonne', () => {
    expect(panelPlan('act3', 2, 2)).toEqual({
      columns: 2,
      perColumn: 1,
      size: 'large',
      shown: 2,
      hidden: 0,
    });
    expect(panelPlan('act3', 3, 2)).toEqual({
      columns: 2,
      perColumn: 1,
      size: 'large',
      shown: 1,
      hidden: 2,
    });
  });

  it('revient à de petits boutons quand la place ne donne qu’une colonne', () => {
    expect(panelPlan('act3', 2, 1)).toMatchObject({ size: 'small', shown: 2, hidden: 0 });
    expect(panelPlan('act3', 3, 1)).toMatchObject({ size: 'small', shown: 1, hidden: 2 });
  });

  it('garde un petit bouton à un panneau d’une seule action', () => {
    expect(panelPlan('act3', 1, 3)).toEqual({
      columns: 1,
      perColumn: 2,
      size: 'small',
      shown: 1,
      hidden: 0,
    });
  });

  it('donne au moins une colonne', () => {
    expect(panelPlan('free', 2, 0).columns).toBe(1);
  });
});

describe('allocateColumns', () => {
  const counts = [
    { cost: 'act1', count: 14 },
    { cost: 'act2', count: 5 },
    { cost: 'free', count: 3 },
    { cost: 'reaction', count: 4 },
    { cost: 'special', count: 4 },
  ] as const;
  const one = PANEL_PADDING + SMALL_SIZE;

  it('donne tout quand la place le permet', () => {
    expect(allocateColumns(counts, 10_000)).toEqual([7, 3, 2, 2, 2]);
  });

  it('répartit les colonnes tour à tour, sans servir un panneau au détriment des autres', () => {
    // Une colonne partout, puis une de plus à chacun, puis le reste à « 1 action ».
    const room = 5 * one + 5 * SMALL_SIZE + SMALL_SIZE;
    expect(allocateColumns(counts, room)).toEqual([3, 2, 2, 2, 2]);
  });

  it('sert la réaction avant l’action libre', () => {
    const room = 5 * one + 3 * SMALL_SIZE;
    expect(allocateColumns(counts, room)).toEqual([2, 2, 1, 2, 1]);
  });

  it('garde une colonne par panneau quand la place manque', () => {
    expect(allocateColumns(counts, 0)).toEqual([1, 1, 1, 1, 1]);
  });

  it('saute un panneau à grands boutons trop large sans arrêter les autres', () => {
    const panels = [
      { cost: 'act1', count: 6 },
      { cost: 'act3', count: 2 },
    ] as const;
    // Le panneau de 3 actions passerait à 2 grands boutons (500) : trop large, il reste à un petit.
    expect(allocateColumns(panels, one + one + SMALL_SIZE)).toEqual([2, 1]);
  });

  it('donne ses grands boutons au panneau de 3 actions quand la place est là', () => {
    const panels = [{ cost: 'act3', count: 2 }] as const;
    expect(allocateColumns(panels, PANEL_PADDING + 2 * LARGE_SIZE)).toEqual([2]);
  });

  it('occupe la largeur annoncée', () => {
    expect(panelsWidth(counts, [1, 1, 1, 1, 1])).toBe(5 * one);
    expect(panelsWidth([{ cost: 'act3', count: 2 }], [2])).toBe(PANEL_PADDING + 2 * LARGE_SIZE);
    expect(panelsWidth([{ cost: 'act3', count: 2 }], [1])).toBe(one);
  });

  it('compte la largeur des petits boutons de frappe', () => {
    expect(strikesWidth(0)).toBe(0);
    expect(strikesWidth(1)).toBe(PANEL_PADDING + SMALL_SIZE);
    expect(strikesWidth(5)).toBe(PANEL_PADDING + 3 * SMALL_SIZE);
  });
});

describe('barLimit', () => {
  const band = { top: 600, bottom: 750 };
  const rect = (left: number, top = 0, bottom = 768) => ({ left, top, right: left + 300, bottom });

  it('s’arrête au premier obstacle qui croise la barre', () => {
    const obstacles = { sidebar: rect(1018), conversation: rect(1002, 690, 750) };
    expect(barLimit(band, 200, obstacles, 1366)).toEqual({ limit: 1002, by: 'conversation' });
  });

  it('ignore ce qui est hors de la bande, avant le début, absent ou sans surface', () => {
    const obstacles = {
      above: rect(500, 0, 100),
      before: rect(100),
      missing: null,
      empty: { left: 600, right: 600, top: 0, bottom: 768 },
    };
    expect(barLimit(band, 200, obstacles, 1366)).toEqual({ limit: 1366, by: 'viewport' });
  });
});
