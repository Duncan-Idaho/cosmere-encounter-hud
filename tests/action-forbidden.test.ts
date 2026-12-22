import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refreshActionGray } from '../src/argon/action-gray';
import { defineActionPanels } from '../src/argon/action-panels';
import { defineStrikePanel } from '../src/argon/weapons';
import { sha256Hex } from '../src/actions/sha256';
import { forbiddenByStatus } from '../src/conditions/forbidden';
import { fakeAction } from './fake-action';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';
import { fakeWeapon } from './fake-items';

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

const handler = vi.fn();
const flags = { actionsAvailableGroups: [{ name: 'base', max: 3, remaining: 3 }] };

interface World {
  statuses?: string[];
  usability?: 'none' | 'warn' | 'block';
  force?: 'none' | 'gm' | 'all';
  isGM?: boolean;
  /** `false` : sans Advanced Encounters ; `upstream` : sans l'API ni la commande propres au fork. */
  module?: 'fork' | 'upstream' | false;
  conditions?: boolean;
  started?: boolean;
}

function world({
  statuses = [],
  usability = 'warn',
  force = 'gm',
  isGM = false,
  module = 'fork',
  conditions = true,
  started = true,
}: World) {
  const me = combatant({ actorId: 'a', statuses, flags });
  const encounter = combat([me], { turn: 0, started });
  const settings: Record<string, unknown> = {
    [`${AE}.checkActionUsability`]: usability,
    [`${AE}.conditionsApplyToActions`]: conditions,
  };
  vi.stubGlobal('game', {
    combat: encounter,
    user: { isGM },
    modules: {
      get: (id: string) =>
        id === AE && module
          ? { active: true, api: module === 'fork' ? { registerMovement() {} } : undefined }
          : undefined,
    },
    settings: {
      settings: new Map(Object.entries(settings)),
      get: (scope: string, key: string) =>
        scope === AE ? settings[`${scope}.${key}`] : key === 'forceGrayed' ? force : {},
    },
    i18n: { localize: (key: string) => key },
    tooltip: { deactivate: vi.fn() },
  });
  vi.stubGlobal('ui', {
    combat: { options: { actions: module === 'fork' ? { standUp: handler } : {} } },
  });
  return { me, encounter };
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

beforeEach(() => handler.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe('règle des états', () => {
  it('calcule l’empreinte SHA-256', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    // Deux blocs.
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('Unconscious interdit tout, sauf l’action permise', () => {
    const out = new Set(['unconscious']);
    expect(forbiddenByStatus(out, 'strike')).toBe(true);
    expect(forbiddenByStatus(out, undefined)).toBe(true);
    expect(forbiddenByStatus(out, ALLOWED)).toBe(false);
    expect(forbiddenByStatus(new Set(['surprised', 'prone']), 'strike')).toBe(false);
    expect(forbiddenByStatus(undefined, 'strike')).toBe(false);
  });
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
    },
  );

  it.each([
    ['sans l’état', {}],
    ['hors d’un combat démarré', { statuses: ['unconscious'], started: false }],
    ['réglage des états coupé', { statuses: ['unconscious'], conditions: false }],
    ['Advanced Encounters d’amont', { statuses: ['unconscious'], module: 'upstream' }],
    ['sans Advanced Encounters', { statuses: ['unconscious'], module: false }],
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

describe('« Se relever »', () => {
  const standUp = async () =>
    (await buttonsOf('free', [])).find((button) => button.label.endsWith('.standUp'));

  it('visible seulement sous Prone', async () => {
    world({ statuses: ['prone'] });
    expect((await standUp())!.visible).toBe(true);
    world({});
    expect((await standUp())!.visible).toBe(false);
  });

  it.each(['restrained', 'immobilized', 'unconscious'])('caché sous %s', async (status) => {
    world({ statuses: ['prone', status] });
    expect((await standUp())!.visible).toBe(false);
  });

  it.each([
    ['hors d’un combat démarré', { started: false }],
    ['réglage des états coupé', { conditions: false }],
  ] as [string, World][])('caché %s', async (_, options) => {
    world({ statuses: ['prone'], ...options });
    expect((await standUp())!.visible).toBe(false);
  });

  it.each(['upstream', false] as const)('absent, Advanced Encounters : %s', async (module) => {
    world({ statuses: ['prone'], module });
    expect(await standUp()).toBeUndefined();
  });

  it('appelle la commande du suivi, sur le combattant de l’acteur', async () => {
    const { me, encounter } = world({ statuses: ['prone'] });
    await (await standUp())!._onLeftClick();

    expect(handler).toHaveBeenCalledOnce();
    expect(handler.mock.contexts[0]).toEqual({ viewed: encounter });
    const [event] = handler.mock.calls[0] as [{ target: Element }];
    expect(event.target.closest<HTMLElement>('.combatant')!.dataset.combatantId).toBe(me.id);
  });

  it('ne fait rien si l’état est parti entre-temps', async () => {
    const { me } = world({ statuses: ['prone'] });
    const button = (await standUp())!;
    me.actor!.statuses.clear();
    await button._onLeftClick();
    expect(handler).not.toHaveBeenCalled();
  });
});
