import { describe, expect, it } from 'vitest';
import { ammoOf, strikeItems, strikeOf, strikeRanges, strikeTooltip } from '../src/weapons/strikes';
import type { ArmedActor, CosmereWeaponConfig, HeldItem } from '../src/types/cosmere';
import { fakeWeapon } from './fake-items';

const action = (id: string, systemId: string, system: object = {}) =>
  ({
    id,
    uuid: `Actor.a.Item.${id}`,
    name: `Nom traduit ${id}`,
    img: `${id}.webp`,
    type: 'action',
    system: { id: systemId, ...system },
  }) as unknown as HeldItem;

const actor = (items: HeldItem[], actions: HeldItem[] = []) =>
  ({ items, actions }) as unknown as ArmedActor;

describe('strikeItems', () => {
  it('donne les armes équipées, main principale avant main secondaire', () => {
    const off = fakeWeapon('knife', { equipped: true, hand: 'off_hand' });
    const stored = fakeWeapon('axe');
    const main = fakeWeapon('sword', { equipped: true });

    expect(strikeItems(actor([off, stored, main]))).toEqual([main, off]);
  });

  it("ajoute l'attaque à mains nues, reconnue par son identifiant et non par son nom", () => {
    const unarmed = action('u', 'unarmed-attack');
    const sword = fakeWeapon('sword', { equipped: true });

    expect(strikeItems(actor([sword], [action('m', 'move'), unarmed]))).toEqual([sword, unarmed]);
  });

  it("reconnaît aussi l'identifiant du Stormlight Handbook", () => {
    const unarmed = action('u', 'unarmed');

    expect(strikeItems(actor([], [action('m', 'move'), unarmed]))).toEqual([unarmed]);
  });

  it('montre les deux quand l’acteur a celle de chaque origine, comme la fiche', () => {
    const system = action('a', 'unarmed-attack');
    const handbook = action('b', 'unarmed');

    expect(strikeItems(actor([], [system, handbook]))).toEqual([system, handbook]);
  });
});

describe('strikeOf', () => {
  it("rend la frappe d'une arme et l'action à mains nues elle-même", () => {
    const strike = action('ephdoc0000000000', 'strike-sword');
    const unarmed = action('u', 'unarmed-attack');

    expect(strikeOf(fakeWeapon('sword', { strikeAction: strike }))).toBe(strike);
    expect(strikeOf(unarmed)).toBe(unarmed);
  });
});

describe('ammoOf', () => {
  it('ne compte des munitions que pour une arme qui en a', () => {
    const bow = fakeWeapon('bow');
    Object.assign(bow.system, { resources: { ammo: { value: 0, max: 3 } } });

    expect(ammoOf(bow)).toBe(0);
    expect(ammoOf(fakeWeapon('sword'))).toBeNull();
  });
});

describe('strikeTooltip', () => {
  const config = {
    skills: { hwp: { label: 'skill.hwp' } },
    damageTypes: { keen: { label: 'damage.keen' } },
    attack: { types: { ranged: { label: 'attack.ranged' } } },
    items: {
      equip: {
        hold: { two_handed: { label: 'hold.two' } },
        hand: { off_hand: { label: 'hand.off' } },
      },
    },
    traits: { weaponTraits: { loaded: { label: 'trait.loaded' }, deadly: { label: 'deadly' } } },
  };
  const options = {
    config: config as unknown as CosmereWeaponConfig,
    localize: (key: string) => `[${key}]`,
    resolveFormula: (formula: string) => formula.replace('@die', '1d4'),
    description: '<p>Longue portée</p>',
  };

  it("détaille compétence, dégâts, portée, prise, munitions et traits de l'arme", () => {
    const strike = action('s', 'strike-bow', {
      skillTest: { resolvedSkill: 'hwp' },
      damage: { formula: '2d6', type: 'keen' },
    });
    const bow = fakeWeapon('<bow>', { twoHanded: true, strikeAction: strike });
    Object.assign(bow.system, {
      attack: { type: 'ranged', range: { value: 150, long: 600, unit: 'ft' } },
      resources: { ammo: { value: 2, max: 3 } },
      traits: { loaded: { active: true, value: 3 }, deadly: { active: false, value: null } },
    });

    expect(strikeTooltip(bow, options)).toEqual({
      title: '&lt;bow&gt;',
      subtitle: '[attack.ranged]',
      description: '<p>Longue portée</p>',
      details: [
        { label: 'cosmere-encounter-hud.tooltip.skill', value: '[skill.hwp]' },
        { label: 'cosmere-encounter-hud.tooltip.damage', value: '2d6 [damage.keen]' },
        { label: 'cosmere-encounter-hud.tooltip.range', value: '150 / 600 ft' },
        { label: 'cosmere-encounter-hud.tooltip.grip', value: '[hold.two]' },
        { label: 'cosmere-encounter-hud.tooltip.ammo', value: '2 / 3' },
      ],
      propertiesLabel: 'cosmere-encounter-hud.tooltip.traits',
      properties: [{ label: '[trait.loaded] 3' }],
    });
  });

  it('montre l’allonge à la place de la portée pour une Reactive Strike', () => {
    const axe = fakeWeapon('axe');
    Object.assign(axe.system, {
      attack: { type: 'melee', range: { value: 20, long: 60, unit: 'ft' } },
    });
    const labels = (reach?: string) =>
      strikeTooltip(axe, { ...options, reach }).details!.map(({ value }) => value);

    expect(labels()).toContain('20 / 60 ft');
    expect(labels('5 ft')).toContain('5 ft');
    expect(labels('5 ft')).not.toContain('20 / 60 ft');
  });

  it("indique la main d'une arme à une main", () => {
    const knife = fakeWeapon('knife', { hand: 'off_hand' });

    expect(strikeTooltip(knife, options).details).toEqual([
      { label: 'cosmere-encounter-hud.tooltip.grip', value: '[hand.off]' },
    ]);
  });

  it('résout la formule des mains nues et ignore ce que l’action ne dit pas', () => {
    const unarmed = action('u', 'unarmed-attack', {
      damage: { formula: '@die', type: null },
    });

    const tooltip = strikeTooltip(unarmed, options);

    expect(tooltip.details).toEqual([
      { label: 'cosmere-encounter-hud.tooltip.damage', value: '1d4' },
    ]);
    expect(tooltip.properties).toEqual([]);
  });
});

describe('strikeRanges', () => {
  const withRange = (range: object | null | undefined) =>
    ({ system: { attack: { range } } }) as unknown as HeldItem;

  it('lit la portée normale et la longue dans attack.range', () => {
    expect(strikeRanges(withRange({ value: 30, long: 120, unit: 'ft' }))).toEqual({
      normal: 30,
      long: 120,
    });
  });

  it("laisse vides les portées que l'arme ne donne pas (0, null, absentes)", () => {
    expect(strikeRanges(withRange({ value: 5, long: 0, unit: 'ft' }))).toEqual({
      normal: 5,
      long: null,
    });
    expect(strikeRanges(withRange(null))).toEqual({ normal: null, long: null });
    expect(strikeRanges({ system: {} } as unknown as HeldItem)).toEqual({
      normal: null,
      long: null,
    });
  });
});
