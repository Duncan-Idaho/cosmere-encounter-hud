import { describe, expect, it } from 'vitest';
import { matchesLoadout, planLoadout, slotUuid } from '../src/weapons/loadout';
import type { HeldItem } from '../src/types/cosmere';
import { fakeEquipment, fakeWeapon } from './fake-items';

const ok = (plan: ReturnType<typeof planLoadout>) => {
  if (!plan.ok) throw new Error(`refusé : ${plan.reason}`);
  return plan;
};
const refusal = (plan: ReturnType<typeof planLoadout>) => {
  if (plan.ok) throw new Error('accepté');
  return { reason: plan.reason, names: plan.names };
};
const plan = (items: HeldItem[], primary: HeldItem | null, secondary: HeldItem | null = null) =>
  planLoadout({ primary, secondary }, items);

describe('planLoadout', () => {
  it('met la première arme en main principale et la seconde en main secondaire', () => {
    const sword = fakeWeapon('sword');
    const knife = fakeWeapon('knife');

    expect(ok(plan([sword, knife], sword, knife)).updates).toEqual([
      { _id: 'sword', 'system.equipped': true, 'system.equip.hand': 'main_hand' },
      { _id: 'knife', 'system.equipped': true, 'system.equip.hand': 'off_hand' },
    ]);
  });

  it('accepte une seule arme dans la case secondaire', () => {
    const knife = fakeWeapon('knife');

    expect(ok(plan([knife], null, knife)).updates).toEqual([
      { _id: 'knife', 'system.equipped': true, 'system.equip.hand': 'off_hand' },
    ]);
  });

  it('équipe une arme à deux mains sans toucher à sa main, comme la fiche', () => {
    const bow = fakeWeapon('bow', { twoHanded: true });

    expect(ok(plan([bow], bow)).updates).toEqual([{ _id: 'bow', 'system.equipped': true }]);
  });

  it('compte une fois la même arme à deux mains placée dans les deux cases', () => {
    const bow = fakeWeapon('bow', { twoHanded: true });

    expect(ok(plan([bow], bow, bow)).updates).toHaveLength(1);
  });

  it('déséquipe les autres armes, en premier, et les nomme', () => {
    const sword = fakeWeapon('sword', { equipped: true });
    const bow = fakeWeapon('bow', { twoHanded: true });

    const result = ok(plan([bow, sword], bow));

    expect(result.updates).toEqual([
      { _id: 'sword', 'system.equipped': false },
      { _id: 'bow', 'system.equipped': true },
    ]);
    expect(result.stowed).toEqual(['sword']);
  });

  it("n'écrit rien quand la fiche correspond déjà au jeu", () => {
    const sword = fakeWeapon('sword', { equipped: true, hand: 'main_hand' });
    const knife = fakeWeapon('knife', { equipped: true, hand: 'off_hand' });

    expect(ok(plan([sword, knife], sword, knife)).updates).toEqual([]);
  });

  it('change de main une arme déjà équipée', () => {
    const sword = fakeWeapon('sword', { equipped: true, hand: 'off_hand' });

    expect(ok(plan([sword], sword)).updates).toEqual([
      { _id: 'sword', 'system.equipped': true, 'system.equip.hand': 'main_hand' },
    ]);
  });

  it("n'écrit rien pour un jeu vide", () => {
    const sword = fakeWeapon('sword', { equipped: true });

    expect(ok(plan([sword], null))).toMatchObject({ updates: [], stowed: [] });
  });

  it('refuse une arme à deux mains avec un autre objet', () => {
    const bow = fakeWeapon('bow', { twoHanded: true });
    const knife = fakeWeapon('knife');
    const refused = { reason: 'twoHanded', names: ['bow'] };

    expect(refusal(plan([bow, knife], bow, knife))).toEqual(refused);
    expect(refusal(plan([bow, knife], knife, bow))).toEqual(refused);
  });

  it('refuse la même arme à une main dans les deux cases', () => {
    const knife = fakeWeapon('knife');

    expect(refusal(plan([knife], knife, knife))).toEqual({ reason: 'sameItem', names: ['knife'] });
  });

  it("refuse un objet que l'acteur n'a pas", () => {
    expect(refusal(plan([], fakeWeapon('stolen')))).toEqual({
      reason: 'notOwned',
      names: ['stolen'],
    });
  });

  it('refuse un objet qui ne se tient pas en main', () => {
    const armor = fakeEquipment('armor', { type: 'wear' });
    const rope = fakeEquipment('rope', { equippable: false });

    expect(refusal(plan([armor], armor))).toEqual({ reason: 'notHeld', names: ['armor'] });
    expect(refusal(plan([rope], rope))).toEqual({ reason: 'notHeld', names: ['rope'] });
  });

  it('accepte un équipement tenu, équipé sans main, comme la fiche', () => {
    const lantern = fakeEquipment('lantern');

    expect(ok(plan([lantern], null, lantern)).updates).toEqual([
      { _id: 'lantern', 'system.equipped': true },
    ]);
  });

  it('ne retire jamais un équipement tenu : refuse quand les mains manquent', () => {
    const lantern = fakeEquipment('lantern', { equipped: true });
    const sword = fakeWeapon('sword');
    const knife = fakeWeapon('knife');

    expect(refusal(plan([lantern, sword, knife], sword, knife))).toEqual({
      reason: 'handsFull',
      names: ['lantern'],
    });
    expect(ok(plan([lantern, sword], sword)).updates).toHaveLength(1);
  });

  it('ne touche pas aux armes toujours équipées et ne leur compte pas de main', () => {
    const claws = fakeWeapon('claws', { equipped: true, alwaysEquipped: true });
    const bow = fakeWeapon('bow', { twoHanded: true });

    const result = ok(plan([claws, bow], bow));
    expect(result.updates).toEqual([{ _id: 'bow', 'system.equipped': true }]);
    expect(result.stowed).toEqual([]);
    expect(ok(plan([claws, bow], claws)).updates).toEqual([]);
  });
});

describe('matchesLoadout', () => {
  const sword = fakeWeapon('sword', { equipped: true });
  const knife = fakeWeapon('knife');

  it('reconnaît le jeu que la fiche porte', () => {
    expect(matchesLoadout({ primary: sword, secondary: null }, [sword, knife])).toBe(true);
    expect(matchesLoadout({ primary: sword, secondary: knife }, [sword, knife])).toBe(false);
    expect(matchesLoadout({ primary: knife, secondary: null }, [sword, knife])).toBe(false);
  });

  it('ne reconnaît pas un jeu vide, ni un jeu refusé', () => {
    expect(matchesLoadout({ primary: null, secondary: null }, [])).toBe(false);
    expect(matchesLoadout({ primary: sword, secondary: sword }, [sword])).toBe(false);
  });
});

describe('slotUuid', () => {
  const hammer = fakeWeapon('hammer');
  const spear = fakeWeapon('spear');
  const owned = [hammer, spear];

  it("ramène la frappe contenue dans une arme à l'arme", () => {
    // Le système donne le même id à la frappe de chaque arme : seul le parent les distingue.
    expect(slotUuid('Actor.a.Item.hammer.Item.ephdoc0000000000', owned)).toBe(hammer.uuid);
    expect(slotUuid('Actor.a.Item.spear.Item.ephdoc0000000000', owned)).toBe(spear.uuid);
  });

  it("laisse l'uuid d'un objet de l'acteur, ou d'un objet qui ne lui appartient pas", () => {
    expect(slotUuid(hammer.uuid, owned)).toBe(hammer.uuid);
    expect(slotUuid('Actor.b.Item.axe.Item.eph', owned)).toBe('Actor.b.Item.axe.Item.eph');
    expect(slotUuid('Item.world', owned)).toBe('Item.world');
  });
});
