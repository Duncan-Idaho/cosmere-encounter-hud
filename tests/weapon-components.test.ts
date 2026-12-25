import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineStrikePanel, defineWeaponSetsClass } from '../src/argon/weapons';
import type { HeldItem } from '../src/types/cosmere';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { fakeWeapon } from './fake-items';
import { fakeCes, modulesWith } from './fake-ces';

const notify = { warn: vi.fn(), info: vi.fn() };
const argonUi = { _actor: null as unknown, refresh: vi.fn() };

beforeEach(() => {
  vi.stubGlobal('ui', { notifications: notify, ARGON: argonUi });
  vi.stubGlobal('game', {
    modules: modulesWith(fakeCes()),
    tooltip: { deactivate: vi.fn() },
    settings: { get: () => 'gm' },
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

function fakeActor(items: HeldItem[]) {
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
  primary: HeldItem | null,
  secondary: HeldItem | null = null,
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

  it("lit la frappe d'une arme déposée dans un jeu comme l'arme", async () => {
    const hammer = fakeWeapon('hammer');
    const actor = fakeActor([hammer]);
    actor.getFlag.mockReturnValue({
      2: { primary: 'Actor.a.Item.hammer.Item.ephdoc0000000000', secondary: null },
    });
    vi.stubGlobal('foundry', {
      utils: {
        deepClone: structuredClone,
        mergeObject: (a: object, b: object) => ({ ...a, ...b }),
      },
    });
    vi.stubGlobal('fromUuid', async (uuid: string) => (uuid === hammer.uuid ? hammer : null));
    const Class = defineWeaponSetsClass(asCoreHud(fakeCoreHud())) as unknown as new () => {
      getDefaultSets(): Promise<object>;
      _getSets(): Promise<object>;
    };
    const sets = new Class();
    Object.defineProperty(sets, 'actor', { value: actor });
    sets.getDefaultSets = async () => ({ 1: { primary: null, secondary: null } });

    expect(await sets._getSets()).toEqual({
      1: { primary: null, secondary: null },
      2: { primary: hammer, secondary: null },
    });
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
      strikeAction: { uuid: 'Actor.a.Item.sword.Item.eph', system: {}, use },
    });
    const actor = fakeActor([sword, fakeWeapon('axe')]);
    const Panel = defineStrikePanel(asCoreHud(fakeCoreHud())) as unknown as new () => {
      label: string;
      _getButtons(): Promise<{ item: HeldItem; _onLeftClick(): Promise<void> }[]>;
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

  it('demande une cible au sélecteur d\u2019Argon, avec les portées de l\u2019arme', async () => {
    const bow = fakeWeapon('bow', {
      equipped: true,
      strikeAction: { uuid: 'u', use: vi.fn() },
    });
    (bow.system as { attack?: object }).attack = { range: { value: 30, long: 120, unit: 'ft' } };
    const Panel = defineStrikePanel(asCoreHud(fakeCoreHud())) as unknown as new () => {
      _getButtons(): Promise<{ targets: number; ranges: object }[]>;
    };
    const panel = new Panel();
    Object.defineProperty(panel, 'actor', { value: fakeActor([bow]) });
    const [button] = await panel._getButtons();

    // Sans jeton (HUD ouvert sans canvas), le sélecteur ne peut pas s'ouvrir : pas de cible demandée.
    expect(button!.targets).toBe(0);
    Object.defineProperty(button, 'token', { value: { id: 't' } });
    expect(button!.targets).toBe(1);
    expect(button!.ranges).toEqual({ normal: 30, long: 120 });
  });
});
