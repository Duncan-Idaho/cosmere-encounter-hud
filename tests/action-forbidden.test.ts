import { afterEach, describe, expect, it, vi } from 'vitest';
import { itemButtons, refreshActionGray } from '../src/argon/action-gray';
import { defineActionPanels } from '../src/argon/action-panels';
import { defineStrikePanel } from '../src/argon/weapons';
import { fakeAction } from './fake-action';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';
import { fakeWeapon } from './fake-items';
import { fakeCes, modulesWith } from './fake-ces';

const AE = 'cosmere-advanced-encounters';
const ALLOWED = 'breathe-stormlight';

interface Button {
  label: string;
  visible: boolean;
  gray: { grayed: boolean; usable: boolean };
  item?: unknown;
  _onLeftClick(): Promise<void>;
}
interface Panel {
  cosmereCost: string;
  _getButtons(): Promise<Button[]>;
}

const flags = { actionsAvailableGroups: [{ name: 'base', max: 3, remaining: 3 }] };

interface World {
  statuses?: string[];
  usability?: 'none' | 'warn' | 'block';
  force?: 'none' | 'gm' | 'all';
  isGM?: boolean;
  conditions?: boolean;
  started?: boolean;
}

function world({
  statuses = [],
  usability = 'warn',
  force = 'gm',
  isGM = false,
  conditions = true,
  started = true,
}: World) {
  const me = combatant({ actorId: 'a', statuses, flags });
  const encounter = combat([me], { turn: 0, started });
  const ces = fakeCes({ allowed: ALLOWED });
  const settings: Record<string, unknown> = {
    [`${AE}.checkActionUsability`]: usability,
    [`${AE}.conditionsApplyToActions`]: conditions,
  };
  vi.stubGlobal('game', {
    combat: encounter,
    user: { isGM },
    modules: modulesWith(ces, (id) => (id === AE ? { active: true } : undefined)),
    settings: {
      settings: new Map(Object.entries(settings)),
      get: (scope: string, key: string) =>
        scope === AE ? settings[`${scope}.${key}`] : key === 'forceGrayed' ? force : {},
    },
    i18n: { localize: (key: string) => key },
    tooltip: { deactivate: vi.fn() },
  });
  vi.stubGlobal('ui', {});
  return { me, ces };
}

async function buttonsOf(cost: string, actions = [fakeAction()]) {
  const actor = { id: 'a', uuid: 'Actor.a', actions };
  const panels = defineActionPanels(asCoreHud(fakeCoreHud()).ARGON).map((Class) => {
    const panel = new Class() as unknown as Panel;
    Object.defineProperty(panel, 'actor', { value: actor });
    return panel;
  });
  const list = await panels.find((panel) => panel.cosmereCost === cost)!._getButtons();
  for (const button of list) Object.defineProperty(button, 'actor', { value: actor });
  return list;
}

const allowed = () => fakeAction({ name: 'Permise', system: { id: ALLOWED } });

afterEach(() => vi.unstubAllGlobals());

describe('boutons d’action sous Unconscious', () => {
  it.each(['none', 'warn', 'block'] as const)('grisés, réglage %s', async (usability) => {
    world({ statuses: ['unconscious'], usability });
    const [button] = await buttonsOf('act1');
    expect(button!.gray.grayed).toBe(true);
  });

  it.each([
    ['reaction', 'rea'],
    ['special', 'spe'],
    ['free', 'fre'],
  ])('grise aussi le panneau %s', async (cost, type) => {
    world({ statuses: ['unconscious'] });
    const list = await buttonsOf(cost, [fakeAction({ cost: { type, value: null } })]);
    expect(list.find((button) => button.item)!.gray.grayed).toBe(true);
  });

  it('grise une frappe', async () => {
    world({ statuses: ['unconscious'] });
    const actor = {
      id: 'a',
      items: [fakeWeapon('sword', { equipped: true, strikeAction: { system: { id: 'strike' } } })],
      actions: [],
    };
    const Class = defineStrikePanel(asCoreHud(fakeCoreHud()));
    const panel = new Class() as unknown as Panel;
    Object.defineProperty(panel, 'actor', { value: actor });
    const [button] = await panel._getButtons();
    Object.defineProperty(button, 'actor', { value: actor });
    expect(button!.gray.grayed).toBe(true);
  });

  it('laisse l’action permise', async () => {
    world({ statuses: ['unconscious'] });
    const [button] = await buttonsOf('act1', [allowed()]);
    expect(button!.gray).toEqual({ grayed: false, usable: true });
  });

  it.each([
    ['none', true, 'warn', false],
    ['gm', true, 'warn', true],
    ['gm', false, 'warn', false],
    ['all', false, 'warn', true],
    ['all', true, 'block', false],
    ['all', true, 'none', true],
  ] as const)(
    'clic, réglage %s, MJ %s, Advanced Encounters « %s » : %s',
    async (force, isGM, usability, used) => {
      world({ statuses: ['unconscious'], force, isGM, usability });
      const action = fakeAction();
      const [button] = await buttonsOf('act1', [action]);
      await button!._onLeftClick();
      expect(action.use).toHaveBeenCalledTimes(used ? 1 : 0);
    },
  );

  it.each([
    ['sans l’état', {}],
    ['hors d’un combat démarré', { statuses: ['unconscious'], started: false }],
    ['réglage des états coupé', { statuses: ['unconscious'], conditions: false }],
  ] as [string, World][])('inchangés %s', async (_, options) => {
    world(options);
    const [button] = await buttonsOf('act1');
    expect(button!.gray).toEqual({ grayed: false, usable: true });
  });

  it('redonne leur aspect à tous les boutons qui en ont un', () => {
    const button = { applyGrayed: vi.fn() };
    refreshActionGray([{}, button]);
    expect(button.applyGrayed).toHaveBeenCalledOnce();
  });
});

describe('« Se relever », action du socle', () => {
  const action = () =>
    fakeAction({
      name: 'Se relever',
      uuid: 'Actor.a.Item.up',
      cost: { type: 'fre', value: null },
      system: { id: 'ces-stand-up' },
    });

  it('grisée debout, même hors d’un combat démarré et réglage des états coupé', async () => {
    for (const options of [{}, { started: false }, { conditions: false }]) {
      world(options);
      const [button] = await buttonsOf('free', [action()]);
      expect(button!.gray.grayed).toBe(true);
    }
  });

  it('libre à terre, pendant son tour', async () => {
    world({ statuses: ['prone'] });
    const [button] = await buttonsOf('free', [action()]);
    expect(button!.gray).toEqual({ grayed: false, usable: true });
  });
});

describe('les boutons d’Argon', () => {
  it('se lisent sans le relevé d’Argon 5 et 6, qui oublie ceux qu’un redessin n’a pas encore posés', () => {
    const button = {};
    const argon = {
      _itemButtons: new Set([button]),
      get itemButtons(): unknown[] {
        throw new Error('oublie les boutons non posés');
      },
    };
    expect(itemButtons(argon)).toEqual([button]);
    expect(itemButtons(undefined)).toEqual([]);
  });

  it('comptent ceux des panneaux et des tiroirs +N, même oubliés par Argon, une seule fois', () => {
    const [kept, forgotten, drawer] = [{}, {}, {}];
    const argon = {
      _itemButtons: new Set([kept]),
      components: { main: [{ buttons: [kept, forgotten], drawerButtons: [drawer] }, {}] },
    };
    expect(itemButtons(argon)).toEqual([kept, forgotten, drawer]);
  });
});
