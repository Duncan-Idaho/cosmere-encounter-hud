import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  focusCost,
  isBasicStrike,
  isReactiveStrike,
  owedStrikes,
  reactiveStrikeOf,
  strikeMode,
  strikeReserved,
  useConfirmed,
  watchOwedStrikes,
} from '../src/weapons/reaction';
import type { ArmedActor, HeldItem } from '../src/types/cosmere';
import type { TurnRights } from '../src/combat/turn';
import { combat, combatant } from './fake-combat';
import { fakeWeapon } from './fake-items';
import { fakeStates } from './fake-states';

const rights: TurnRights = { isGM: false, force: 'gm' };

const action = (systemId: string, extra: object = {}) =>
  ({
    uuid: `Actor.a.Item.${systemId}`,
    name: systemId,
    type: 'action',
    system: { id: systemId },
    ...extra,
  }) as unknown as HeldItem;

const reactive = action('reactive_strike');

const actor = (actions: HeldItem[]) => ({ actions, items: [] }) as unknown as ArmedActor;

const reactions = (remaining: number, actions = 0) => ({
  actionsAvailableGroups: [{ name: 'base', max: 3, remaining: actions }],
  reactionsAvailable: [{ name: 'base', max: 1, remaining }],
});

describe('identifiants', () => {
  it('reconnaît Reactive Strike du système et du Handbook, et Strike', () => {
    expect(isReactiveStrike(reactive)).toBe(true);
    expect(isReactiveStrike(action('reactive-strike'))).toBe(true);
    expect(isReactiveStrike(action('strike'))).toBe(false);
    expect(isBasicStrike(action('strike'))).toBe(true);
    expect(isBasicStrike(reactive)).toBe(false);
  });

  it('prend la Reactive Strike utilisable de l’acteur', () => {
    const unusable = action('reactive-strike', { parent: { hasUsableActions: false } });
    expect(reactiveStrikeOf(actor([action('strike'), unusable, reactive]))).toBe(reactive);
    expect(reactiveStrikeOf(actor([unusable]))).toBeNull();
  });

  it('lit le coût en focus', () => {
    const paid = action('reactive_strike', {
      system: {
        id: 'reactive_strike',
        activation: { consumption: [{ resource: 'foc', value: { min: 1, max: 1 } }] },
      },
    });
    expect(focusCost(paid)).toBe(1);
    expect(focusCost(reactive)).toBe(0);
  });
});

describe('strikeMode', () => {
  const encounters = (api: object) => vi.stubGlobal('game', { modules: { get: () => ({ api }) } });
  beforeEach(() => encounters({}));
  afterEach(() => vi.unstubAllGlobals());

  const mode = (
    me: ReturnType<typeof combatant>,
    {
      current = false,
      owed = false,
      reaction = reactive as HeldItem | null,
      started = true,
      allowed = true,
    } = {},
  ) =>
    strikeMode({
      combat: combat([me], { started, turn: current ? 0 : null }),
      combatant: me,
      rights,
      reaction,
      owed,
      strike: action('strike-sword'),
      allowed,
    });

  it('vaut une réaction hors de son tour, avec une réaction et Reactive Strike', () => {
    expect(mode(combatant({ flags: reactions(1) }))).toBe('reaction');
  });

  it('reste une frappe ordinaire à son tour', () => {
    expect(mode(combatant({ flags: reactions(1, 3) }), { current: true })).toBe('normal');
  });

  it('reste ordinaire sans réaction, sans Reactive Strike, hors combat ou sous un état', () => {
    expect(mode(combatant({ flags: reactions(0) }))).toBe('normal');
    expect(mode(combatant({ flags: reactions(1) }), { reaction: null })).toBe('normal');
    expect(mode(combatant({ flags: reactions(1) }), { started: false })).toBe('normal');
    const out = combatant({ flags: reactions(1), statuses: ['unconscious'] });
    // Sans les fonctions du fork, rien n'est interdit.
    expect(mode(out)).toBe('reaction');
    encounters(fakeStates());
    expect(mode(out)).toBe('normal');
    expect(strikeMode({ combat: null, combatant: null, rights, reaction: reactive })).toBe(
      'normal',
    );
  });

  it('lit la frappe réservée par le fork d’Advanced Encounters', () => {
    const flags = reactions(0);
    flags.actionsAvailableGroups.push({
      name: 'Reactive Strike',
      max: 1,
      remaining: 1,
      filter: 'cosmere-advanced-encounters.freeStrike',
    } as never);
    const me = combatant({ flags });
    expect(mode(me)).toBe('owed');
    expect(mode(me, { allowed: false })).toBe('normal');
  });

  it('reste ordinaire pour une arme ou une attaque que Reactive Strike ne permet pas', () => {
    const me = combatant({ flags: reactions(1) });
    expect(mode(me, { allowed: false })).toBe('normal');
    expect(mode(me, { allowed: false, owed: true })).toBe('normal');
  });

  it('une Reactive Strike déjà payée laisse la frappe due, même sans réaction', () => {
    expect(mode(combatant({ flags: reactions(0) }), { owed: true })).toBe('owed');
    const out = combatant({ flags: reactions(0), statuses: ['unconscious'] });
    encounters(fakeStates());
    expect(mode(out, { owed: true })).toBe('normal');
  });
});

describe('hooks du système', () => {
  let hooks: Map<string, Set<(...args: unknown[]) => void>>;
  const call = (name: string, ...args: unknown[]) =>
    [...(hooks.get(name) ?? [])].forEach((hook) => hook(...args));
  const me = { uuid: 'Actor.a' };
  const game: { combat?: unknown } = {};

  beforeEach(() => {
    hooks = new Map();
    vi.stubGlobal('Hooks', {
      on: (name: string, hook: (...args: unknown[]) => void) => {
        if (!hooks.has(name)) hooks.set(name, new Set());
        hooks.get(name)!.add(hook);
        return hook;
      },
      off: (name: string, hook: (...args: unknown[]) => void) => hooks.get(name)!.delete(hook),
    });
    game.combat = { started: true };
    vi.stubGlobal('game', game);
  });
  afterEach(() => {
    owedStrikes.clear();
    vi.unstubAllGlobals();
  });

  it('confirme une utilisation par le hook, pas par la valeur rendue', async () => {
    const used = action('reactive_strike', {
      use: vi.fn(async () => {
        call('cosmere-rpg.useItem', used, { actor: me });
        return null;
      }),
    });
    const cancelled = action('reactive_strike', { use: vi.fn(async () => null) });

    await expect(useConfirmed(used, me as unknown as Actor)).resolves.toBe(true);
    await expect(useConfirmed(cancelled, me as unknown as Actor)).resolves.toBe(false);
    expect(hooks.get('cosmere-rpg.useItem')!.size).toBe(0);
  });

  it('attend que le fork ait réservé la frappe avant de la lancer', async () => {
    const flags = reactions(0);
    const me = combatant({ flags, actorId: 'a' });
    (game as { modules?: unknown }).modules = {
      get: () => ({ api: { registerActionFilter: () => {} } }),
    };
    game.combat = combat([me]);
    let done = false;
    const waiting = strikeReserved({ id: 'a' }).then(() => (done = true));

    call('updateCombatant');
    await Promise.resolve();
    expect(done).toBe(false);
    flags.actionsAvailableGroups.push({
      name: 'Reactive Strike',
      max: 1,
      remaining: 1,
      filter: 'cosmere-advanced-encounters.freeStrike',
    } as never);
    call('updateCombatant');
    await waiting;
    expect(done).toBe(true);
    expect(hooks.get('updateCombatant')!.size).toBe(0);
  });

  it('n’attend pas l’amont, et pas plus que le délai une version qui ne réserve rien', async () => {
    const me = combatant({ flags: reactions(0), actorId: 'a' });
    game.combat = combat([me]);
    (game as { modules?: unknown }).modules = { get: () => ({}) };
    await strikeReserved({ id: 'a' });

    (game as { modules?: unknown }).modules = {
      get: () => ({ api: { registerActionFilter: () => {} } }),
    };
    vi.useFakeTimers();
    const waiting = strikeReserved({ id: 'a' });
    await vi.advanceTimersByTimeAsync(3000);
    await waiting;
    vi.useRealTimers();
  });

  it('retient la frappe due après Reactive Strike, jusqu’à la frappe', () => {
    const changed = vi.fn();
    watchOwedStrikes(changed);

    call('cosmere-rpg.useItem', reactive, { actor: me });
    expect(owedStrikes.has(me.uuid)).toBe(true);
    call('cosmere-rpg.useItem', action('move'), { actor: me });
    expect(owedStrikes.has(me.uuid)).toBe(true);
    const weapon = fakeWeapon('sword', { strikeAction: action('strike-x') });
    call('cosmere-rpg.useItem', { ...weapon.strikeAction, isStrikeAction: true }, { actor: me });
    expect(owedStrikes.has(me.uuid)).toBe(false);

    call('cosmere-rpg.useItem', reactive, { actor: me });
    call('cosmere-rpg.useItem', action('unarmed'), { actor: me });
    expect(owedStrikes.has(me.uuid)).toBe(false);
    expect(changed).toHaveBeenCalledTimes(4);

    // L'attaque d'un adversaire est une action ordinaire.
    const villain = { uuid: 'Actor.b', type: 'adversary' };
    const activation = { type: 'skill_test', cost: { type: 'act', value: 1 } };
    call('cosmere-rpg.useItem', reactive, { actor: villain });
    call(
      'cosmere-rpg.useItem',
      action('strike-claw', { system: { id: 'strike-claw', activation } }),
      { actor: villain },
    );
    expect(owedStrikes.has(villain.uuid)).toBe(false);
  });

  it('perd la frappe due au début de son tour et à la fin du combat', () => {
    watchOwedStrikes(() => {});
    const turn = { started: true, combatant: { actor: me } };

    call('cosmere-rpg.useItem', reactive, { actor: me });
    call('updateCombat', turn, { flags: {} });
    expect(owedStrikes.has(me.uuid)).toBe(true);
    call('updateCombat', turn, { turn: 0 });
    expect(owedStrikes.has(me.uuid)).toBe(false);

    call('cosmere-rpg.useItem', reactive, { actor: me });
    call('deleteCombat', turn);
    expect(owedStrikes.has(me.uuid)).toBe(false);
  });

  it('hors combat, aucune frappe due', () => {
    watchOwedStrikes(() => {});
    game.combat = undefined;
    call('cosmere-rpg.useItem', reactive, { actor: me });
    expect(owedStrikes.size).toBe(0);
  });
});
