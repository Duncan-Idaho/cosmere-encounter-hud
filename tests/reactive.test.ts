import { describe, expect, it } from 'vitest';
import type { ArmedActor, HeldItem } from '../src/types/cosmere';
import { reactiveAllowed, reactiveItems, reactiveReach } from '../src/weapons/reactive';
import { fakeWeapon } from './fake-items';

const character = { type: 'character' };
const adversary = { type: 'adversary' };

const weapon = (id: string, attack: object, traits: object = {}) => {
  const item = fakeWeapon(id, { equipped: true });
  Object.assign(item.system, { attack, traits });
  return item;
};

const attack = (
  id: string,
  text = '',
  {
    cost = { type: 'act', value: 1 } as object,
    type = 'skill_test',
    formula = null as string | null,
  } = {},
) =>
  ({
    id,
    uuid: `Actor.a.Item.${id}`,
    name: id,
    type: 'action',
    system: {
      id,
      activation: { type, cost },
      damage: { formula },
      description: { value: `<p>${text}</p>` },
    },
  }) as unknown as HeldItem;

const axe = weapon('axe', { type: 'melee', range: { value: 20, long: 60, unit: 'ft' } });
const bow = weapon('bow', { type: 'ranged', range: { value: 80, long: 320, unit: 'ft' } });
const sword = weapon('sword', { type: 'melee', range: null });
const spear = weapon(
  'spear',
  { type: 'melee', range: { value: 5, long: null, unit: 'ft' } },
  { reach: { active: true } },
);
const unarmed = attack('unarmed-attack');

const REACH = 'Attack +4; Reach 10 ft.; Targets one';
const BOTH = 'Attack +8; Reach 5 ft. or range 20/60 ft.; Targets one';
const RANGE = 'Attack +4; Range 150/600 ft; Targets one';

describe('reactiveAllowed', () => {
  it('permet les armes de mêlée, de jet comprises, et les mains nues ; pas les armes à distance', () => {
    for (const item of [axe, sword, spear, unarmed]) {
      expect(reactiveAllowed(item, character)).toBe(true);
      expect(reactiveAllowed(item, adversary)).toBe(true);
    }
    expect(reactiveAllowed(bow, character)).toBe(false);
    expect(reactiveAllowed(bow, adversary)).toBe(false);
  });

  it('permet à un adversaire une attaque à 1 action qui a une allonge', () => {
    expect(reactiveAllowed(attack('strike-claw', REACH), adversary)).toBe(true);
    expect(reactiveAllowed(attack('strike-dagger', BOTH), adversary)).toBe(true);
    expect(reactiveAllowed(attack('bite', REACH), adversary)).toBe(true);
    // Balises et espaces insécables dans le texte du système.
    const tagged = 'Attack +2; <strong>Reach</strong>&nbsp;5 ft.';
    expect(reactiveAllowed(attack('strike-mace', tagged), adversary)).toBe(true);
  });

  it('refuse l’attaque qui n’a qu’une portée, et celle à 2 actions', () => {
    expect(reactiveAllowed(attack('strike-longbow', RANGE), adversary)).toBe(false);
    const two = { cost: { type: 'act', value: 2 }, formula: '2d8' };
    expect(reactiveAllowed(attack('kick', REACH, two), adversary)).toBe(false);
  });

  it('n’exclut pas une attaque dont le texte ne dit ni allonge ni portée', () => {
    expect(reactiveAllowed(attack('strike-claw'), adversary)).toBe(true);
    expect(reactiveAllowed(attack('claws', '', { formula: '1d6' }), adversary)).toBe(true);
  });

  it('ignore ce qui n’est pas une attaque, et les actions d’un personnage', () => {
    expect(reactiveAllowed(attack('grapple'), adversary)).toBe(false);
    expect(reactiveAllowed(attack('strike', '', { type: 'utility' }), adversary)).toBe(false);
    const rage = attack('rage', '', { type: 'utility', formula: '1d6' });
    expect(reactiveAllowed(rage, adversary)).toBe(false);
    expect(reactiveAllowed(attack('strike-claw', REACH), character)).toBe(false);
  });
});

describe('reactiveItems', () => {
  const ids = (actor: object) => reactiveItems(actor as ArmedActor).map(({ id }) => id);

  it('donne les armes de mêlée tenues puis les mains nues', () => {
    const items = [bow, axe, fakeWeapon('stored')];
    expect(ids({ ...character, items, actions: [unarmed] })).toEqual(['axe', 'unarmed-attack']);
    expect(ids({ ...character, items: [bow], actions: [] })).toEqual([]);
  });

  it('ajoute les attaques d’un adversaire, sans doubler la frappe de ses armes ni ses mains nues', () => {
    const strike = { ...attack('strike-axe', REACH), isStrikeAction: true };
    const actions = [
      strike,
      unarmed,
      attack('strike-claw', REACH),
      attack('strike-longbow', RANGE),
    ];
    expect(ids({ ...adversary, items: [axe], actions })).toEqual([
      'axe',
      'unarmed-attack',
      'strike-claw',
    ]);
  });
});

describe('reactiveReach', () => {
  it('donne l’allonge, jamais la portée de jet', () => {
    expect(reactiveReach(axe)).toBe(5);
    expect(reactiveReach(sword)).toBe(5);
    expect(reactiveReach(unarmed)).toBe(5);
    // Le trait Reach ajoute la portée de l'arme.
    expect(reactiveReach(spear)).toBe(10);
  });

  it('lit celle d’un adversaire dans son texte, ou dit qu’elle est inconnue', () => {
    expect(reactiveReach(attack('strike-claw', REACH))).toBe(10);
    expect(reactiveReach(attack('strike-dagger', BOTH))).toBe(5);
    expect(reactiveReach(attack('strike-claw'))).toBeNull();
  });
});
