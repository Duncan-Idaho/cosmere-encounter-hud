import type { CosmereItem, EquipHand } from '../src/types/cosmere';

interface Options {
  equipped?: boolean;
  alwaysEquipped?: boolean;
  equippable?: boolean;
}

function fakeItem(
  id: string,
  type: string,
  system: object,
  { equippable = true }: Options,
  extra: object = {},
): CosmereItem {
  return {
    id,
    uuid: `Actor.a.Item.${id}`,
    name: id,
    img: `${id}.webp`,
    type,
    system,
    isEquippable: () => equippable,
    ...extra,
  } as unknown as CosmereItem;
}

export function fakeWeapon(
  id: string,
  options: Options & { twoHanded?: boolean; hand?: EquipHand; strikeAction?: object } = {},
): CosmereItem {
  const { equipped = false, alwaysEquipped = false, twoHanded = false } = options;
  return fakeItem(
    id,
    'weapon',
    {
      equipped,
      alwaysEquipped,
      equip: {
        type: 'hold',
        hold: twoHanded ? 'two_handed' : 'one_handed',
        // À une main, la valeur préparée est la main principale tant que rien n'est enregistré.
        hand: options.hand ?? (twoHanded ? null : 'main_hand'),
      },
    },
    options,
    { strikeAction: options.strikeAction },
  );
}

export function fakeEquipment(
  id: string,
  options: Options & { type?: 'hold' | 'wear' | 'equip'; twoHanded?: boolean } = {},
): CosmereItem {
  const { equipped = false, alwaysEquipped = false, type = 'hold', twoHanded = false } = options;
  return fakeItem(
    id,
    'equipment',
    {
      equipped,
      alwaysEquipped,
      equip: { type, hold: twoHanded ? 'two_handed' : null, hand: null },
    },
    options,
  );
}
