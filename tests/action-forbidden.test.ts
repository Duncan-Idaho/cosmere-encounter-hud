import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainGray, itemButtons, refreshActionGray } from '../src/argon/action-gray';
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
  gray: { grayed: boolean; usable: boolean; reason?: string };
  item?: unknown;
  _onLeftClick(): Promise<void>;
}
interface Panel {
  cosmereCost: string;
  _getButtons(): Promise<Button[]>;
}

interface World {
  statuses?: string[];
  usability?: 'none' | 'warn' | 'block';
  force?: 'none' | 'gm' | 'all';
  isGM?: boolean;
  conditions?: boolean;
  started?: boolean;
  /** Son tour est en cours. */
  playing?: boolean;
  remaining?: number;
}

const warn = vi.fn();

function world({
  statuses = [],
  usability = 'warn',
  force = 'gm',
  isGM = false,
  conditions = true,
  started = true,
  playing = true,
  remaining = 3,
}: World) {
  const flags = {
    actionsAvailableGroups: [{ name: 'base', max: 3, remaining }],
    reactionsAvailable: [{ name: 'base', max: 1, remaining: 0 }],
  };
  const me = combatant({ actorId: 'a', statuses, flags });
  const encounter = combat([me], { turn: playing ? 0 : null, started });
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
  vi.stubGlobal('ui', { notifications: { warn } });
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

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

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
      // Refusé, il dit la phrase du socle ; forcé, les modules qui appliquent la règle avertissent.
      expect(warn.mock.calls).toEqual(used ? [] : [['U']]);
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

describe('la raison du grisé', () => {
  const KEY = 'cosmere-encounter-hud.unavailable';

  it.each([
    ['pas son tour', 'act1', 'act', { playing: false }, `${KEY}.turn`],
    ['plus d’actions', 'act1', 'act', { remaining: 0 }, `${KEY}.actions`],
    ['plus de réaction', 'reaction', 'rea', {}, `${KEY}.reactions`],
    ['un état avant le décompte', 'act1', 'act', { statuses: ['unconscious'], remaining: 0 }, 'U'],
  ] as [string, string, string, World, string][])('%s', async (_, cost, type, options, reason) => {
    world(options);
    const action = fakeAction({ cost: { type, value: 1 } });
    const [button] = await buttonsOf(cost, [action]);
    expect(button!.gray).toMatchObject({ grayed: true, usable: false, reason });
    await button!._onLeftClick();
    expect(warn.mock.calls).toEqual([[reason]]);
    expect(action.use).not.toHaveBeenCalled();
  });

  it('ce que l’action exige, même hors combat', async () => {
    world({ started: false });
    const up = fakeAction({ uuid: 'up', system: { id: 'ces-stand-up' } });
    const [button] = await buttonsOf('act1', [up]);
    expect(button!.gray).toMatchObject({ grayed: true, reason: 'S' });
  });

  it('se lit en tête de l’infobulle, échappée ; rien pour un bouton permis', () => {
    vi.stubGlobal('foundry', { utils: { escapeHTML: (text: string) => `[${text}]` } });
    const data = { title: '', description: 'texte' };
    explainGray(data, { grayed: false, usable: true });
    expect(data.description).toBe('texte');
    explainGray(data, { grayed: true, usable: true, reason: 'R' });
    expect(data.description).toBe('<p class="ceh-unavailable">[R]</p>texte');
  });

  it('une frappe refusée le dit sans ouvrir le sélecteur de cibles', async () => {
    world({ playing: false });
    const use = vi.fn();
    const actor = {
      id: 'a',
      items: [
        fakeWeapon('sword', { equipped: true, strikeAction: { system: { id: 'strike' }, use } }),
      ],
      actions: [],
    };
    const panel = new (defineStrikePanel(asCoreHud(fakeCoreHud())))() as unknown as Panel;
    Object.defineProperty(panel, 'actor', { value: actor });
    const [button] = (await panel._getButtons()) as (Button & { targets: number })[];
    Object.defineProperty(button, 'actor', { value: actor });
    Object.defineProperty(button, 'token', { value: { id: 't' } });
    expect(button!.targets).toBe(0);
    await button!._onLeftClick();
    expect(warn.mock.calls).toEqual([[`${KEY}.turn`]]);
    expect(use).not.toHaveBeenCalled();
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
