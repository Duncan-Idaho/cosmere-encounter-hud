import { describe, expect, it } from 'vitest';
import { allocateColumns, barLimit, panelPlan, panelsWidth } from '../src/layout/bar';

describe('panelPlan', () => {
  it('range deux petits boutons par colonne quand tout tient', () => {
    expect(panelPlan('act1', 4, 2)).toEqual({ columns: 2, perColumn: 2, shown: 4, hidden: 0 });
    // Impair : la dernière colonne n'a qu'un bouton, qui prend toute la hauteur.
    expect(panelPlan('act2', 5, 9)).toEqual({ columns: 3, perColumn: 2, shown: 5, hidden: 0 });
  });

  it('finit par un +N qui prend la dernière place', () => {
    expect(panelPlan('act1', 14, 3)).toEqual({ columns: 3, perColumn: 2, shown: 5, hidden: 9 });
    expect(panelPlan('reaction', 3, 1)).toEqual({ columns: 1, perColumn: 2, shown: 1, hidden: 2 });
  });

  it('garde les actions à 3 actions en boutons pleins', () => {
    expect(panelPlan('act3', 2, 2)).toEqual({ columns: 2, perColumn: 1, shown: 2, hidden: 0 });
    expect(panelPlan('act3', 3, 2)).toEqual({ columns: 2, perColumn: 1, shown: 1, hidden: 2 });
    expect(panelPlan('act3', 2, 1)).toEqual({ columns: 1, perColumn: 1, shown: 0, hidden: 2 });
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

  it('donne tout quand la place le permet', () => {
    expect(allocateColumns(counts, 10_000)).toEqual([7, 3, 2, 2, 2]);
  });

  it('répartit les colonnes tour à tour, sans servir un panneau au détriment des autres', () => {
    // Une colonne partout (5 × 121), puis une de plus à chacun, puis le reste à « 1 action ».
    const room = 5 * 121 + 5 * 105 + 105;
    expect(allocateColumns(counts, room)).toEqual([3, 2, 2, 2, 2]);
  });

  it('sert la réaction avant l’action libre', () => {
    const room = 5 * 121 + 3 * 105;
    expect(allocateColumns(counts, room)).toEqual([2, 2, 1, 2, 1]);
  });

  it('garde une colonne par panneau quand la place manque', () => {
    expect(allocateColumns(counts, 0)).toEqual([1, 1, 1, 1, 1]);
  });

  it('saute un panneau plein trop large sans arrêter les autres', () => {
    const panels = [
      { cost: 'act1', count: 6 },
      { cost: 'act3', count: 2 },
    ] as const;
    expect(allocateColumns(panels, 121 + 191 + 110)).toEqual([2, 1]);
  });

  it('occupe la largeur annoncée', () => {
    expect(panelsWidth(counts, [1, 1, 1, 1, 1])).toBe(5 * 121);
    expect(panelsWidth([{ cost: 'act3', count: 2 }], [2])).toBe(16 + 2 * 175);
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
