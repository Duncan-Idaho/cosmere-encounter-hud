// Modules de règles demandés par le banc réaliste, et garde des instances.
import { describe, expect, it } from 'vitest';
import { assertInstanceName, universeModules, withoutUrls } from './e2e/content';

describe('universeModules', () => {
  it('donne le Handbook et le World Guide de chaque univers', () => {
    for (const universe of ['stormlight', 'mistborn']) {
      expect(universeModules(universe)).toEqual([
        `cosmere-rpg-${universe}-handbook`,
        `cosmere-rpg-${universe}-worldguide`,
      ]);
    }
  });

  it('refuse un univers inconnu', () => {
    expect(() => universeModules('roshar')).toThrow(/univers inconnu/);
  });
});

describe('withoutUrls', () => {
  it("retire d'un message les adresses de téléchargement, qui portent un accès", () => {
    expect(withoutUrls('échec de https://r2.example/pkg.zip?verify=abc (403)')).toBe(
      'échec de <adresse> (403)',
    );
  });
});

describe('assertInstanceName', () => {
  it("refuse l'instance de recette de l'humain", () => {
    expect(() => assertInstanceName('hud-recette')).toThrow(/hud-recette/);
    expect(() => assertInstanceName('HUD-Recette')).toThrow();
    expect(() => assertInstanceName('hud-demo')).not.toThrow();
  });
});
