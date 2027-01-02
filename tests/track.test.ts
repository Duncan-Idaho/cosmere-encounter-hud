import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchTravel } from '../src/movement/track';

const MODULE = 'cosmere-encounter-hud';

function combatant(id: string, tokenId = 't') {
  const flags = new Map<string, unknown>();
  return {
    id,
    tokenId,
    sceneId: 's',
    getFlag: (_scope: string, key: string) => flags.get(key),
    setFlag: vi.fn(async (_scope: string, key: string, value: unknown) => {
      await Promise.resolve();
      flags.set(key, value);
    }),
    update: vi.fn(async (changes: { flags: Record<string, Record<string, unknown>> }) => {
      await Promise.resolve();
      for (const scope of Object.values(changes.flags)) {
        for (const [key, value] of Object.entries(scope)) flags.set(key, value);
      }
    }),
    set: (key: string, value: unknown) => flags.set(key, value),
    get: (key: string) => flags.get(key),
    travel: () => flags.get('travel'),
  };
}

type Combatant = ReturnType<typeof combatant>;

const hooks = new Map<string, (...args: unknown[]) => void>();
const user = { id: 'me' };
const users = { activeGM: { isSelf: true } };
let combats: { started: boolean; combatant?: Combatant; combatants: Combatant[] }[] = [];

beforeEach(() => {
  hooks.clear();
  vi.stubGlobal('Hooks', {
    on: (name: string, callback: (...args: unknown[]) => void) => {
      const earlier = hooks.get(name);
      hooks.set(name, (...args) => {
        earlier?.(...args);
        callback(...args);
      });
    },
  });
  vi.stubGlobal('game', {
    user,
    users,
    get combats() {
      return combats;
    },
  });
  users.activeGM.isSelf = true;
  watchTravel();
});
afterEach(() => vi.unstubAllGlobals());

const token = (history: { movementId: string; cost: number; action: string }[]) => ({
  id: 't',
  parent: { id: 's' },
  movementHistory: history,
});
const step = (movementId: string, cost: number) => ({ movementId, cost, action: 'walk' });
const settle = () => new Promise((resolve) => setTimeout(resolve));

/** Le hook `updateToken` d'un déplacement. */
async function move(
  history: ReturnType<typeof step>[],
  { options = {}, userId = 'me', changes = { _movementHistory: [] } as object } = {},
) {
  hooks.get('updateToken')!(token(history), changes, options, userId);
  await settle();
}

describe('suivi du parcours', () => {
  it('note le déplacement de celui qui agit', async () => {
    const me = combatant('c1');
    combats = [{ started: true, combatant: me, combatants: [me] }];

    await move([step('a', 10)]);

    expect(me.setFlag).toHaveBeenCalledWith(MODULE, 'travel', [
      { id: 'a', mode: 'walk', distance: 10 },
    ]);
  });

  it('n’écrit que chez l’auteur du déplacement', async () => {
    const me = combatant('c1');
    combats = [{ started: true, combatant: me, combatants: [me] }];

    await move([step('a', 10)], { userId: 'other' });

    expect(me.setFlag).not.toHaveBeenCalled();
  });

  it('ne compte pas hors du tour, ni avant le combat, ni pour un autre jeton', async () => {
    const me = combatant('c1');
    const other = combatant('c2', 'u');
    combats = [{ started: true, combatant: other, combatants: [me, other] }];
    await move([step('a', 10)]);
    combats = [{ started: false, combatant: me, combatants: [me] }];
    await move([step('a', 10)]);

    expect(me.setFlag).not.toHaveBeenCalled();
    expect(other.setFlag).not.toHaveBeenCalled();
  });

  it('ignore les mises à jour sans déplacement', async () => {
    const me = combatant('c1');
    combats = [{ started: true, combatant: me, combatants: [me] }];

    await move([step('a', 10)], { changes: { name: 'x' } });

    expect(me.setFlag).not.toHaveBeenCalled();
  });

  it('ne perd pas deux déplacements rapprochés', async () => {
    const me = combatant('c1');
    combats = [{ started: true, combatant: me, combatants: [me] }];

    hooks.get('updateToken')!(token([step('a', 10)]), { _movementHistory: [] }, {}, 'me');
    await move([step('a', 10), step('b', 5)]);

    expect(me.travel()).toHaveLength(2);
  });

  it('retire au retour arrière, même une fois le tour fini', async () => {
    const me = combatant('c1');
    const turn: (typeof combats)[number] = { started: true, combatant: me, combatants: [me] };
    combats = [turn];
    await move([step('a', 10)]);
    await move([step('a', 10), step('b', 5)]);
    turn.combatant = undefined;

    await move([step('a', 10)], { options: { isUndo: true } });

    expect(me.travel()).toEqual([{ id: 'a', mode: 'walk', distance: 10 }]);
  });

  it('remet à zéro celui dont le tour commence, pas à la fin d’un tour', async () => {
    const me = combatant('c1');
    const next = combatant('c2', 'u');
    const turn = { started: true, combatant: me, combatants: [me, next] };
    combats = [turn];
    await move([step('a', 10)]);
    await next.setFlag(MODULE, 'travel', [{ id: 'z', mode: 'walk', distance: 5 }]);

    hooks.get('updateCombat')!({ ...turn, combatant: undefined }, { turn: null });
    await settle();
    expect(me.travel()).toHaveLength(1);

    hooks.get('updateCombat')!({ ...turn, combatant: next }, { turn: 1 });
    await settle();
    expect(next.travel()).toEqual([]);
    expect(me.travel()).toHaveLength(1);
  });

  it('remet tout le monde à zéro au changement de round', async () => {
    const me = combatant('c1');
    const turn = { started: true, combatant: me, combatants: [me] };
    combats = [turn];
    await move([step('a', 10)]);

    hooks.get('updateCombat')!({ ...turn, combatant: undefined }, { round: 2, turn: null });
    await settle();

    expect(me.travel()).toEqual([]);
  });

  it('laisse la remise à zéro au MJ actif', async () => {
    users.activeGM.isSelf = false;
    const me = combatant('c1');
    const turn = { started: true, combatant: me, combatants: [me] };
    combats = [turn];
    await move([step('a', 10)]);

    hooks.get('updateCombat')!(turn, { round: 2 });
    await settle();

    expect(me.travel()).toHaveLength(1);
  });

  describe('budget rendu au retour arrière', () => {
    const undo = (history: ReturnType<typeof step>[]) =>
      move(history, { options: { isUndo: true } });

    it('rend le coût du déplacement annulé, dans son mode', async () => {
      const me = combatant('c1');
      me.set('remainingMovementFromLastAction', { walk: 15, fly: 0 });
      combats = [{ started: true, combatant: me, combatants: [me] }];
      await move([step('a', 10)]);

      await undo([]);
      await settle();

      expect(me.get('remainingMovementFromLastAction')).toEqual({ walk: 25, fly: 0 });
      expect(me.travel()).toEqual([]);
    });

    it('rend aussi l’action qu’Advanced Encounters avait ouverte pour ce déplacement', async () => {
      const me = combatant('c1');
      me.set('remainingMovementFromLastAction', { walk: 0 });
      me.set('actionsUsed', []);
      me.set('actionsAvailableGroups', [{ remaining: 3 }]);
      combats = [{ started: true, combatant: me, combatants: [me] }];
      hooks.get('createCombatant')!(me);
      // Advanced Encounters ouvre 25 et consomme une action, puis le jeton bouge.
      me.set('remainingMovementFromLastAction', { walk: 25 });
      me.set('actionsUsed', ['Move']);
      me.set('actionsAvailableGroups', [{ remaining: 2 }]);
      hooks.get('updateCombatant')!(me, {});
      await move([step('a', 10)]);
      me.set('remainingMovementFromLastAction', { walk: 15 });

      await undo([]);
      await settle();

      expect(me.get('remainingMovementFromLastAction')).toEqual({ walk: 0 });
      expect(me.get('actionsUsed')).toEqual([]);
      expect(me.get('actionsAvailableGroups')).toEqual([{ remaining: 3 }]);
    });

    describe('action et budget écrits en deux temps (fork 2.0.3)', () => {
      /** Le combattant en début de tour, connu du module. */
      const ready = () => {
        const me = combatant('c1');
        me.set('remainingMovementFromLastAction', { walk: 0 });
        me.set('actionsUsed', []);
        me.set('actionsAvailableGroups', [{ remaining: 3 }]);
        combats = [{ started: true, combatant: me, combatants: [me] }];
        hooks.get('createCombatant')!(me);
        return me;
      };
      const write = (me: Combatant, values: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(values)) me.set(key, value);
        hooks.get('updateCombatant')!(me, {});
      };
      const spend = (me: Combatant, ...names: string[]) =>
        write(me, {
          actionsUsed: names,
          actionsAvailableGroups: [{ remaining: 3 - names.length }],
        });

      it('rend l’action dépensée avant que le budget ne soit ouvert', async () => {
        const me = ready();
        spend(me, 'Move');
        write(me, { remainingMovementFromLastAction: { walk: 25 } });
        await move([step('a', 10)]);
        me.set('remainingMovementFromLastAction', { walk: 15 });

        await undo([]);
        await settle();

        expect(me.get('remainingMovementFromLastAction')).toEqual({ walk: 0 });
        expect(me.get('actionsUsed')).toEqual([]);
        expect(me.get('actionsAvailableGroups')).toEqual([{ remaining: 3 }]);
      });

      it('garde les actions dépensées avant celle qui a ouvert le budget', async () => {
        const me = ready();
        spend(me, 'Strike');
        spend(me, 'Strike', 'Move');
        write(me, { remainingMovementFromLastAction: { walk: 25 } });
        await move([step('a', 10)]);

        await undo([]);
        await settle();

        expect(me.get('actionsUsed')).toEqual(['Strike']);
        expect(me.get('actionsAvailableGroups')).toEqual([{ remaining: 2 }]);
      });

      it('ne rend pas une action dépensée bien avant l’ouverture du budget', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        const me = ready();
        spend(me, 'Strike');
        vi.advanceTimersByTime(2_000);
        write(me, { remainingMovementFromLastAction: { walk: 25 } });
        await move([step('a', 10)]);

        await undo([]);
        await settle();

        expect(me.get('actionsUsed')).toEqual(['Strike']);
        vi.useRealTimers();
      });
    });

    it('ne rend rien hors du tour du combattant', async () => {
      const me = combatant('c1');
      me.set('remainingMovementFromLastAction', { walk: 15 });
      const turn: (typeof combats)[number] = { started: true, combatant: me, combatants: [me] };
      combats = [turn];
      await move([step('a', 10)]);
      turn.combatant = undefined;

      await undo([]);
      await settle();

      expect(me.update).not.toHaveBeenCalled();
      expect(me.travel()).toEqual([]);
    });
  });

  describe('tour annulé (Unturn)', () => {
    const unturn = { flags: { 'cosmere-rpg': { activated: false } } };

    it('remet à zéro le parcours du combattant dont l’activation est annulée', async () => {
      const monster = combatant('c1');
      const hero = combatant('c2', 'u');
      combats = [{ started: true, combatant: monster, combatants: [monster, hero] }];
      await move([step('a', 10)]);
      await hero.setFlag(MODULE, 'travel', [{ id: 'z', mode: 'walk', distance: 5 }]);

      hooks.get('updateCombatant')!(monster, unturn);
      await settle();

      expect(monster.travel()).toEqual([]);
      expect(hero.travel()).toHaveLength(1);
    });

    it('ignore les autres changements et les activations', async () => {
      const me = combatant('c1');
      combats = [{ started: true, combatant: me, combatants: [me] }];
      await move([step('a', 10)]);

      hooks.get('updateCombatant')!(me, { flags: { 'cosmere-rpg': { activated: true } } });
      hooks.get('updateCombatant')!(me, { initiative: 3 });
      await settle();

      expect(me.travel()).toHaveLength(1);
    });

    it('laisse la remise à zéro au MJ actif', async () => {
      users.activeGM.isSelf = false;
      const me = combatant('c1');
      combats = [{ started: true, combatant: me, combatants: [me] }];
      await move([step('a', 10)]);

      hooks.get('updateCombatant')!(me, unturn);
      await settle();

      expect(me.travel()).toHaveLength(1);
    });
  });
});
