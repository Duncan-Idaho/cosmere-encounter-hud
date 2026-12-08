import { describe, expect, it } from 'vitest';
import { barLimit, capacity, summarize, type Rect } from './e2e/layout/capacity';

const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('barLimit', () => {
  const band = { top: 600, bottom: 750 };

  it('prend le bord gauche de l’obstacle le plus proche, dans la bande de la barre', () => {
    const obstacles = { chat: rect(1290, 700, 230, 45), sidebar: rect(1530, 0, 36, 758) };
    expect(barLimit(band, 200, obstacles, 1566)).toEqual({ limit: 1290, by: 'chat' });
  });

  it('ignore un obstacle hors de la bande ou à gauche du début de la barre', () => {
    const obstacles = { controls: rect(10, 10, 60, 280), players: rect(10, 680, 150, 60) };
    expect(barLimit(band, 200, obstacles, 1366)).toEqual({ limit: 1366, by: 'viewport' });
  });

  it('ignore un obstacle sans surface (élément masqué)', () => {
    expect(barLimit(band, 200, { chat: rect(900, 700, 0, 0) }, 1366).by).toBe('viewport');
  });
});

describe('capacity', () => {
  // Une colonne de deux petits boutons : 105 px CSS ; un panneau ajoute 16 px de marges.
  const unit = { column: 105, panel: 16 };

  it('compte les colonnes qui tiennent dans un seul panneau', () => {
    expect(capacity(1000, 1, unit, 0.5)).toEqual({ columns: 18, icons: 36 });
  });

  it('retire les marges de chaque panneau', () => {
    // 1000 px affichés = 2000 px CSS ; 5 panneaux : 80 px de marges ; 1920 / 105 = 18,3.
    expect(capacity(1000, 5, unit, 0.5)).toEqual({ columns: 18, icons: 36 });
    // 10 panneaux : 160 px ; 1840 / 105 = 17,5.
    expect(capacity(1000, 10, unit, 0.5)).toEqual({ columns: 17, icons: 34 });
  });

  it('ne rend jamais moins de zéro', () => {
    expect(capacity(10, 3, unit, 0.5)).toEqual({ columns: 0, icons: 0 });
  });
});

describe('summarize', () => {
  const base = {
    scale: 0.5,
    band: { top: 600, bottom: 750 },
    start: 200,
    end: 900,
    obstacles: { conversation: rect(1200, 700, 300, 50) },
    transient: { notifications: rect(900, 20, 300, 730) },
    unit: { column: 105, panel: 16, fullButton: 175 },
    fixed: { turn: 380, strikes: 366, macro: 191 },
    counts: { act1: 5, act2: 2, reaction: 1, free: 0 },
  };

  it('mesure la place jusqu’à l’obstacle fixe, et signale les notifications à part', () => {
    const s = summarize(base, 1600);
    expect(s.limit).toEqual({ limit: 1200, by: 'conversation' });
    expect(s.limitWithNotifications).toEqual({ limit: 900, by: 'notifications' });
    expect(s.available).toBe(1000);
    expect(s.currentOverlaps).toBe(false);
  });

  it('compte les colonnes, à vide et après tour, frappes et macros', () => {
    const s = summarize(base, 1600);
    expect(s.columnsEmptyBar).toBe(18);
    // 2000 px CSS − 937 de panneaux fixes − 3 panneaux × 16 = 1015 ; / 105 = 9,7.
    expect(s.columnsForActions).toBe(9);
    // 1063 / 121 = 8,8.
    expect(s.maxPanels).toBe(8);
    expect(s.smallButton).toBe(53);
  });

  it('compte les colonnes voulues : deux actions par colonne, par coût', () => {
    const s = summarize(base, 1600);
    expect(s.neededAct12).toBe(4);
    expect(s.neededAll).toBe(5);
  });

  it('signale une barre actuelle qui recouvre la saisie', () => {
    expect(summarize({ ...base, end: 1300 }, 1600).currentOverlaps).toBe(true);
  });
});
