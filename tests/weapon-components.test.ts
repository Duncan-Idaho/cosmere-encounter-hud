import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineStrikePanel, defineWeaponSetsClass } from '../src/argon/weapons';
import { followEquipment } from '../src/argon/follow-equipment';
import type { CosmereItem } from '../src/types/cosmere';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { fakeWeapon } from './fake-items';

const notify = { warn: vi.fn(), info: vi.fn() };
const argonUi = { _actor: null as unknown, refresh: vi.fn() };

beforeEach(() => {
  vi.stubGlobal('ui', { notifications: notify, ARGON: argonUi });
  vi.stubGlobal('game', {
    i18n: {
      localize: (key: string) => key,
      format: (key: string, data: { names: string }) => `${key}:${data.names}`,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function fakeActor(items: CosmereItem[]) {
  return {
    items,
    actions: [],
    updateEmbeddedDocuments: vi.fn(async () => []),
    getFlag: vi.fn(),
    setFlag: vi.fn(async () => {}),
  };
}

interface Sets {
  actor: object;
  element: object;
  getSetData(): Promise<object>;
  _onClick(event: object): Promise<void>;
}

function clickSet(
  actor: ReturnType<typeof fakeActor>,
  primary: CosmereItem | null,
  secondary: CosmereItem | null = null,
) {
  const Class = defineWeaponSetsClass(asCoreHud(fakeCoreHud())) as unknown as new () => Sets;
  const sets = new Class();
  Object.defineProperty(sets, 'actor', { value: actor });
  Object.defineProperty(sets, 'element', { value: { querySelectorAll: () => [] } });
  sets.getSetData = async () => ({ sets: { 2: { primary, secondary } }, active: '1' });
  return sets._onClick({
    preventDefault() {},
    stopPropagation() {},
    currentTarget: { dataset: { set: '2' } },
  });
}

describe("jeux d'armes", () => {
  it('écrit la fiche, retient le jeu et annonce les armes rangées', async () => {
    const sword = fakeWeapon('sword', { equipped: true });
    const bow = fakeWeapon('bow', { twoHanded: true });
    const actor = fakeActor([sword, bow]);

    await clickSet(actor, bow);

    expect(actor.updateEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      { _id: 'sword', 'system.equipped': false },
      { _id: 'bow', 'system.equipped': true },
    ]);
    expect(actor.setFlag).toHaveBeenCalledWith('enhancedcombathud', 'activeWeaponSet', '2');
    expect(notify.info).toHaveBeenCalledWith('cosmere-encounter-hud.weapons.stowed:sword');
  });

  it('refuse avec un message sans rien écrire', async () => {
    const bow = fakeWeapon('bow', { twoHanded: true });
    const knife = fakeWeapon('knife');
    const actor = fakeActor([bow, knife]);

    await clickSet(actor, bow, knife);

    expect(actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
    expect(actor.setFlag).not.toHaveBeenCalled();
    expect(notify.warn).toHaveBeenCalledWith('cosmere-encounter-hud.weapons.refused.twoHanded:bow');
  });

  it("ne change pas la fiche au rendu : seul un clic l'écrit", async () => {
    const Class = defineWeaponSetsClass(asCoreHud(fakeCoreHud())) as unknown as new () => {
      _onSetChange(): Promise<void>;
    };

    await expect(new Class()._onSetChange()).resolves.toBeUndefined();
  });
});

describe('panneau de frappe', () => {
  it('a un bouton par arme équipée, qui utilise sa frappe', async () => {
    const use = vi.fn(async () => null);
    const sword = fakeWeapon('sword', {
      equipped: true,
      strikeAction: { uuid: 'Actor.a.Item.sword.Item.eph', use },
    });
    const actor = fakeActor([sword, fakeWeapon('axe')]);
    const Panel = defineStrikePanel(asCoreHud(fakeCoreHud())) as unknown as new () => {
      label: string;
      _getButtons(): Promise<{ item: CosmereItem; _onLeftClick(): Promise<void> }[]>;
    };
    const panel = new Panel();
    Object.defineProperty(panel, 'actor', { value: actor });

    const buttons = await panel._getButtons();

    expect(panel.label).toBe('cosmere-encounter-hud.panel.strikes');
    expect(buttons.map((button) => button.item)).toEqual([sword]);
    Object.defineProperty(buttons[0], 'actor', { value: actor });
    await buttons[0]!._onLeftClick();
    expect(use).toHaveBeenCalledWith({ actor });
  });
});

describe('suivi de la fiche', () => {
  const hooked = () => {
    const hooks = new Map<string, (...args: unknown[]) => void>();
    vi.stubGlobal('Hooks', {
      on: (name: string, callback: (...args: unknown[]) => void) => hooks.set(name, callback),
    });
    followEquipment();
    return hooks.get('updateItem')!;
  };

  it("redessine le HUD quand l'équipement de l'acteur affiché change", () => {
    const update = hooked();
    const actor = {};
    argonUi._actor = actor;

    update({ parent: actor }, { system: { equipped: true } });
    update({ parent: actor }, { system: { equip: { hand: 'off_hand' } } });

    expect(argonUi.refresh).toHaveBeenCalledTimes(2);
  });

  it('ignore les autres changements et les autres acteurs', () => {
    const update = hooked();
    const actor = {};
    argonUi._actor = actor;

    update({ parent: actor }, { name: 'Épée' });
    update({ parent: {} }, { system: { equipped: true } });

    expect(argonUi.refresh).not.toHaveBeenCalled();
  });
});
