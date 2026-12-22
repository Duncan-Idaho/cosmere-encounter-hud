import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actionsView,
  defineMovementPanel,
  movementView,
  selectMode,
  watchMovement,
} from '../src/argon/movement-hud';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';

const AE = {
  actionsAvailableGroups: [{ max: 3, remaining: 2, name: 'base' }],
  remainingMovementFromLastAction: { walk: 10, swim: 0, fly: 0, blink: 0 },
};

const actor = {
  id: 'a',
  system: {
    movement: {
      walk: { rate: { value: 25 } },
      swim: { rate: { value: 0 } },
      fly: { rate: { value: 40 } },
    },
  },
};
const token = { id: 't', document: { movementAction: 'fly', parent: { grid: { distance: 5 } } } };

const game: { combat: ReturnType<typeof combat> | null } = { combat: null };

beforeEach(() => {
  vi.stubGlobal('game', {
    get combat() {
      return game.combat;
    },
    i18n: { localize: (key: string) => `[${key}]` },
  });
  vi.stubGlobal('CONFIG', {
    COSMERE: { movement: { types: { walk: { label: 'Walk' }, fly: { label: 'Fly' } } } },
    Token: { movement: { actions: { blink: { label: 'Blink' } } } },
  });
});
afterEach(() => vi.unstubAllGlobals());

/** Un composant posé sur l'acteur « a » (Argon donne `actor` et `token`). */
function panel(onToken: object = token) {
  const Panel = defineMovementPanel(asCoreHud(fakeCoreHud()));
  const component = new Panel();
  Object.defineProperties(component, { actor: { value: actor }, token: { value: onToken } });
  return component;
}

describe('zone de déplacement', () => {
  it('n’est visible que dans un combat démarré où l’acteur est', () => {
    game.combat = null;
    expect(panel().visible).toBe(false);
    game.combat = combat([combatant({ actorId: 'a' })], { started: false });
    expect(panel().visible).toBe(false);
    game.combat = combat([combatant({ actorId: 'b' })]);
    expect(panel().visible).toBe(false);
    game.combat = combat([combatant({ actorId: 'a' })]);
    expect(panel().visible).toBe(true);
  });

  it('rassemble vitesses, budget, parcours et actions, le mode du jeton mis en avant', () => {
    const me = combatant({ actorId: 'a', flags: AE });
    const getFlag = me.getFlag;
    me.getFlag = (scope: string, key: string) =>
      scope === 'cosmere-encounter-hud' && key === 'travel'
        ? [{ id: 'm', mode: 'walk', distance: 15 }]
        : getFlag(scope, key);
    game.combat = combat([me]);

    const view = movementView(panel())!;

    expect(
      view.map(({ mode, label, active, grid }) => ({
        mode,
        label,
        active,
        cells: [grid.traveled, grid.open, grid.potential],
      })),
    ).toEqual([
      { mode: 'walk', label: '[Walk]', active: false, cells: [3, 2, 10] },
      { mode: 'fly', label: '[Fly]', active: true, cells: [0, 0, 16] },
    ]);
  });

  it('nomme par Foundry un mode que le système ignore', () => {
    game.combat = combat([
      combatant({
        actorId: 'a',
        flags: { remainingMovementFromLastAction: { blink: 10 } },
      }),
    ]);

    const blink = movementView(panel())!.find(({ mode }) => mode === 'blink')!;

    expect(blink.label).toBe('[Blink]');
    expect(blink.grid.open).toBe(2);
  });
});

describe('prévisualisation du glissement', () => {
  it('ajoute les cases consommées par le trajet, sans toucher à l’état réel', () => {
    game.combat = combat([combatant({ actorId: 'a', flags: AE })]);

    const walk = movementView(panel(), { walk: 15 })!.find(({ mode }) => mode === 'walk')!;

    expect(walk.grid.preview).toBe(3);
    expect(walk.grid.open).toBe(2);
    expect(walk.grid.columns[0]).toEqual(['preview', 'preview', 'empty', 'empty', 'empty']);
    expect(walk.grid.columns[1]!.filter((cell) => cell === 'preview')).toHaveLength(1);
  });
});

describe('choix du mode d’un clic', () => {
  it('pose le mode sur le jeton, sauf s’il y est déjà', () => {
    const update = vi.fn();
    const clicking = { ...token, document: { ...token.document, movementAction: 'walk', update } };
    const component = panel(clicking);

    selectMode(component, 'fly');
    expect(update).toHaveBeenCalledWith({ movementAction: 'fly' });
    update.mockClear();
    selectMode(component, 'walk');
    expect(update).not.toHaveBeenCalled();
  });

  it('sans jeton, ne fait rien', () => {
    expect(() => selectMode(panel(null as never), 'fly')).not.toThrow();
  });
});

describe('actions de la colonne', () => {
  it('les lit sur l’entrée en cours, rien hors d’un combat démarré', () => {
    game.combat = null;
    expect(actionsView(panel())).toEqual([]);
    game.combat = combat([combatant({ actorId: 'a', flags: AE })]);
    expect(actionsView(panel())).toEqual([
      { name: null, actions: [true, false, false], reactions: [] },
    ]);
    game.combat = combat([combatant({ actorId: 'a', flags: AE })], { started: false });
    expect(actionsView(panel())).toEqual([]);
  });
});

describe('redessin différé', () => {
  it.each([
    ['ouvert', actor, 1],
    ['fermé', null, 0],
  ])('HUD %s', (_, shown, times) => {
    vi.useFakeTimers();
    const hooks = new Map<string, () => void>();
    vi.stubGlobal('Hooks', {
      on: (name: string, callback: () => void) => hooks.set(name, callback),
    });
    const Panel = defineMovementPanel(asCoreHud(fakeCoreHud()));
    const movement = new Panel();
    const updateMovement = vi.spyOn(movement, 'updateMovement').mockImplementation(() => {});
    const updateSidePortraitHuds = vi.fn();
    vi.stubGlobal('ui', {
      ARGON: { _actor: shown, components: { movement }, updateSidePortraitHuds },
    });

    watchMovement(Panel);
    hooks.get('updateActor')!();
    vi.runAllTimers();

    expect(updateMovement).toHaveBeenCalledTimes(times);
    expect(updateSidePortraitHuds).toHaveBeenCalledTimes(times);
    vi.useRealTimers();
  });
});
