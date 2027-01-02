import { describe, expect, it } from 'vitest';
import { infusionReach } from '../src/infusions/range';
import { endingIds, infusionRows, type InfusionContext } from '../src/infusions/model';
import type { Infusion } from '../src/types/enhanced-system';

const i18n = {
  localize: (key: string) => key.replace('cosmere-encounter-hud.infusions.', ''),
  format: (key: string, data: Record<string, string | number>) =>
    `${key.replace('cosmere-encounter-hud.infusions.', '')} ${Object.values(data).join(' ')}`,
};

function infusion(id: string, over: Partial<Infusion> = {}): Infusion {
  return {
    id,
    author: 'Actor.a',
    surge: 'grv',
    target: 'character',
    points: 3,
    upkeep: {},
    progress: 0,
    last: null,
    effect: `Actor.b.ActiveEffect.${id}`,
    carrier: { type: 'actor', uuid: 'Actor.b', name: 'Garde' },
    ...over,
  };
}

const own = (id: string, over: Partial<Infusion> = {}) =>
  infusion(id, {
    target: 'self',
    points: null,
    carrier: { type: 'actor', uuid: 'Actor.a', name: 'Radieux' },
    ...over,
  });

function context(over: Partial<InfusionContext> = {}): InfusionContext {
  return {
    infusions: [],
    investiture: { value: 4, max: 6 },
    inCombat: true,
    dead: false,
    outOfReach: () => false,
    surgeName: (key) => key.toUpperCase(),
    holderName: () => null,
    holds: () => false,
    ranks: () => 2,
    ...over,
  };
}

const ending = (over: Partial<InfusionContext>) => [...endingIds(context(over))];

describe('endingIds', () => {
  it('marque le dernier point, pas les autres', () => {
    expect(ending({ infusions: [infusion('a', { points: 1 }), infusion('b')] })).toEqual(['a']);
  });

  it('ne marque rien hors combat', () => {
    expect(ending({ infusions: [infusion('a', { points: 1 })], inCombat: false })).toEqual([]);
  });

  it('suit la cadence : le point ne tombe pas à ce tour', () => {
    const slow = { points: 1, upkeep: { every: { ranks: 'grv' } } };
    expect(ending({ infusions: [infusion('a', slow)] })).toEqual([]);
    expect(ending({ infusions: [infusion('a', { ...slow, progress: 1 })] })).toEqual(['a']);
    const minutes = { points: 1, upkeep: { units: 'minutes' as const }, progress: 5 };
    expect(ending({ infusions: [infusion('a', minutes)] })).toEqual(['a']);
  });

  it('ne marque pas ce qui est gratuit tant que l’auteur a de l’investiture', () => {
    const free = (kind: 'always' | 'held' | 'ask') =>
      infusion('a', { points: 1, upkeep: { free: kind } });
    expect(ending({ infusions: [free('always')] })).toEqual([]);
    expect(ending({ infusions: [free('ask')] })).toEqual([]);
    expect(ending({ infusions: [free('held')] })).toEqual(['a']);
    expect(ending({ infusions: [free('held')], holds: () => true })).toEqual([]);
    expect(ending({ infusions: [free('always')], investiture: { value: 0, max: 6 } })).toEqual([
      'a',
    ]);
  });

  it('paie les infusions sur soi l’une après l’autre', () => {
    const infusions = [own('a'), own('b')];
    expect(ending({ infusions, investiture: { value: 2, max: 6 } })).toEqual([]);
    expect(ending({ infusions, investiture: { value: 1, max: 6 } })).toEqual(['b']);
    expect(ending({ infusions, investiture: { value: 0, max: 6 } })).toEqual(['a', 'b']);
  });

  it('finit une cible en plus avec son origine', () => {
    const infusions = [infusion('a', { points: 1 }), infusion('b', { points: null, parent: 'a' })];
    expect(ending({ infusions })).toEqual(['a', 'b']);
  });
});

describe('infusionRows', () => {
  const rows = (over: Partial<InfusionContext>) => infusionRows(context(over), i18n);

  it('dit la surge, le porteur et les points', () => {
    const [row] = rows({ infusions: [infusion('a')] });
    expect(row).toMatchObject({ surge: 'GRV', carrier: 'Garde', state: 'points 3' });
  });

  it('nomme le lieu, ou le porteur d’un objet', () => {
    const boot = infusion('a', { carrier: { type: 'item', uuid: 'Item.x', name: 'Botte' } });
    const door = infusion('b', { target: 'location', location: 'la porte' });
    const holderName = ({ carrier }: Infusion) => (carrier.type === 'item' ? 'Garde' : null);
    const [first, second] = rows({ infusions: [boot, door], holderName });
    expect(first!.carrier).toBe('held Botte Garde');
    expect(second!.carrier).toBe('la porte');
  });

  it('sur soi : entretenue par son investiture, sans réinfusion ni reprise', () => {
    const [row] = rows({ infusions: [own('a')] });
    expect(row!.state).toBe('own');
    expect(row!.carrier).toBe('');
    expect(row!.gestures.map(({ id, blocked }) => [id, blocked])).toEqual([
      ['reinfuse', 'blocked.own'],
      ['recover', 'blocked.own'],
      ['stop', ''],
    ]);
  });

  const carried = (id: string, name: string) =>
    infusion(id, {
      points: null,
      parent: 'a',
      carrier: { type: 'actor', uuid: `Actor.${id}`, name },
    });

  it('dit une infusion partagée en une ligne : les points une fois, ses porteurs', () => {
    // La cible en plus avant son origine : l'ordre de la liste du socle n'est pas garanti.
    const list = [carried('b', 'Loup'), infusion('a', { points: 2 }), carried('c', 'Ours')];
    const shown = rows({ infusions: [...list, infusion('d')] });
    expect(shown).toHaveLength(2);
    expect(shown[0]).toMatchObject({ id: 'a', carrier: 'carriers 3', state: 'points 2', lost: 2 });
    expect(shown[0]!.targets).toEqual([
      { id: 'a', label: 'Garde', stop: null },
      { id: 'b', label: 'Loup', stop: 'stopOne Loup' },
      { id: 'c', label: 'Ours', stop: 'stopOne Ours' },
    ]);
    expect(shown[0]!.gestures.map(({ label }) => label)).toEqual([
      'reinfuse',
      'recover',
      'stopAll',
    ]);
    expect(shown[1]).toMatchObject({ id: 'd', carrier: 'Garde', targets: [] });
  });

  it('une infusion sur soi partagée : l’auteur est nommé « sur soi »', () => {
    const [row, ...rest] = rows({ infusions: [own('a'), carried('b', 'Loup')] });
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ state: 'own', lost: 0 });
    expect(row!.targets.map(({ label }) => label)).toEqual(['self', 'Loup']);
  });

  it('dit pourquoi un geste est impossible', () => {
    const blocked = (over: Partial<InfusionContext>) =>
      rows({ infusions: [infusion('a')], ...over })[0]!.gestures.map((each) => each.blocked);
    expect(blocked({})).toEqual(['', '', '']);
    expect(blocked({ investiture: { value: 0, max: 6 } })).toEqual(['blocked.empty', '', '']);
    expect(blocked({ investiture: { value: 6, max: 6 } })).toEqual(['', 'blocked.full', '']);
    expect(blocked({ outOfReach: () => true })).toEqual(['blocked.range', 'blocked.range', '']);
    expect(blocked({ outOfReach: (_, gesture) => gesture === 'recover' })).toEqual([
      '',
      'blocked.range',
      '',
    ]);
    expect(blocked({ dead: true })).toEqual(['blocked.dead', 'blocked.dead', '']);
  });

  it('une infusion partagée est à portée par la plus proche de ses cibles', () => {
    const list = [infusion('a'), infusion('b', { points: null, parent: 'a' })];
    const [row] = rows({ infusions: list, outOfReach: ({ id }) => id === 'a' });
    expect(row!.gestures[0]!.blocked).toBe('');
  });

  it('met en avant ce qui finit et avertit que l’arrêt perd les points', () => {
    const [row] = rows({ infusions: [infusion('a', { points: 1 })] });
    expect(row).toMatchObject({ ending: true, lost: 1 });
    expect(rows({ infusions: [own('b')] })[0]!.lost).toBe(0);
  });
});

describe('infusionReach', () => {
  it('le contact, le lien de spren pour les illusions, et le plus grand des talents', () => {
    expect(infusionReach('grv', [], true)).toBe(5);
    expect(infusionReach('ill', [], true)).toBe(30);
    expect(infusionReach('ill', [], false)).toBe(5);
    expect(infusionReach('grv', [{ feet: 20 }, { bond: 100 }], true)).toBe(20);
    expect(infusionReach('ill', [{ bond: 100 }], true)).toBe(100);
    expect(infusionReach('grv', [{ feet: 20, surges: ['adh'] }], true)).toBe(5);
  });
});
