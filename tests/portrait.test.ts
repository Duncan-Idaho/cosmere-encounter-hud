import { describe, expect, it } from 'vitest';
import { formatPortrait } from '../src/portrait/format';
import { fakeActor, i18n, INJURY_TYPES, injury, path, resource } from './fake-actor';

const format = (actor = fakeActor()) => formatPortrait(actor, INJURY_TYPES, i18n);

describe('formatPortrait : ressources', () => {
  it('donne PV et focalisation en « valeur / max »', () => {
    const { resources } = format(
      fakeActor({ resources: { hea: resource(7, 12), foc: resource(0, 4), inv: resource(0, 0) } }),
    );

    expect(resources).toEqual([
      { id: 'hea', label: 'cosmere-encounter-hud.resource.hea', value: 7, max: 12, text: '7 / 12' },
      { id: 'foc', label: 'cosmere-encounter-hud.resource.foc', value: 0, max: 4, text: '0 / 4' },
    ]);
  });

  it("ajoute l'investiture quand son maximum est positif", () => {
    const { resources } = format(
      fakeActor({ resources: { hea: resource(1, 1), foc: resource(1, 1), inv: resource(0, 3) } }),
    );

    expect(resources.map(({ id, text }) => [id, text])).toContainEqual(['inv', '0 / 3']);
  });

  it("n'écrit jamais « undefined » pour une ressource absente", () => {
    const { resources } = format(fakeActor({ resources: {} }));

    expect(resources.map(({ text }) => text)).toEqual(['0 / 0', '0 / 0']);
  });
});

describe('formatPortrait : voies', () => {
  it('joint les noms des voies', () => {
    const items = [path('Guerrier'), path('Marchevent')];

    expect(format(fakeActor({ items })).paths).toBe('Guerrier · Marchevent');
  });

  it('est vide sans voie', () => {
    expect(format().paths).toBe('');
  });
});

describe('formatPortrait : blessures', () => {
  it('donne le type et la durée restante', () => {
    const items = [injury('a', 'Côte fêlée', 'shallow_injury', 3), path('Guerrier')];

    expect(format(fakeActor({ items })).injuries).toEqual([
      {
        id: 'a',
        name: 'Côte fêlée',
        img: 'a.svg',
        detail: 'cosmere-encounter-hud.injury.remaining{"type":"Blessure légère","days":3}',
      },
    ]);
  });

  it('ne donne que le type pour une blessure permanente, la mort ou une durée inconnue', () => {
    const items = [
      injury('p', 'Œil perdu', 'permanent_injury', 1),
      injury('d', 'Trépas', 'death', 1),
      injury('n', 'Bleu', 'shallow_injury', null),
    ];

    expect(format(fakeActor({ items })).injuries.map(({ detail }) => detail)).toEqual([
      'Blessure permanente',
      'Mort',
      'Blessure légère',
    ]);
  });

  it("range les permanentes d'abord, puis par durée restante décroissante", () => {
    const items = [
      injury('court', 'a', 'shallow_injury', 1),
      injury('long', 'b', 'shallow_injury', 5),
      injury('perm', 'c', 'permanent_injury', null),
    ];

    expect(format(fakeActor({ items })).injuries.map(({ id }) => id)).toEqual([
      'perm',
      'long',
      'court',
    ]);
  });

  it('supporte un type inconnu', () => {
    const items = [injury('x', 'Étrange', 'autre', 2)];

    expect(format(fakeActor({ items })).injuries[0]?.detail).toBe(
      'cosmere-encounter-hud.injury.remaining{"type":"autre","days":2}',
    );
  });
});

describe('feuille de style : lisibilité du bloc du portrait', () => {
  it("supprime le dégradé (mask-image) d'Argon sur le bloc de détails", async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('styles/hud.css', 'utf8');
    expect(css).toMatch(
      /\.portrait-stat-block\.player-details\.player-details-bottom\s*\{[^}]*mask-image:\s*none/,
    );
  });
});
