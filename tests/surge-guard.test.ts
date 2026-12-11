import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSurgeGuard,
  encountersRegistersMovement,
  GUARD_WINDOW,
  isPowerAction,
  undoGrowth,
} from '../src/movement/surge-guard';

const AE = 'cosmere-advanced-encounters';
const KEY = 'remainingMovementFromLastAction';

function fakeCombatant(budget: Record<string, number>) {
  const state = { budget };
  return {
    state,
    id: 'c1',
    getFlag: (scope: string, key: string) =>
      scope === AE && key === KEY ? state.budget : undefined,
    setFlag: vi.fn(async (_scope: string, _key: string, value: Record<string, number>) => {
      state.budget = value;
    }),
  };
}

const combatOf = (...combatants: ReturnType<typeof fakeCombatant>[]) => ({
  started: true,
  getCombatantsByActor: () => combatants,
});
const surge = { type: 'action', parent: { type: 'power' } };
const changed = { flags: { [AE]: { [KEY]: { walk: 25 } } } };

describe('isPowerAction', () => {
  it('reconnaît une action issue d’une surge, pas Move ni un talent', () => {
    expect(isPowerAction(surge)).toBe(true);
    expect(isPowerAction({ type: 'action', parent: { type: 'character' } })).toBe(false);
    expect(isPowerAction({ type: 'action', parent: { type: 'talent' } })).toBe(false);
    expect(isPowerAction({ type: 'power' })).toBe(false);
  });
});

describe('undoGrowth', () => {
  it('rend le budget d’avant quand il n’a fait que grandir', () => {
    expect(undoGrowth({ walk: 5 }, { walk: 30 })).toEqual({ walk: 5 });
    expect(undoGrowth({}, { fly: 25 })).toEqual({});
  });
  it('ne touche à rien si le budget n’a pas grandi ou a diminué', () => {
    expect(undoGrowth({ walk: 5 }, { walk: 5 })).toBeNull();
    expect(undoGrowth({ walk: 5 }, { walk: 0, fly: 25 })).toBeNull();
  });
});

describe('garde des surges', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('retire le déplacement ajouté après l’usage d’une action de surge', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 5, fly: 0 });
    guard.used(combatOf(c), surge, {});
    c.state.budget = { walk: 30, fly: 0 };
    guard.updated(c, changed);
    expect(c.setFlag).toHaveBeenCalledWith(AE, KEY, { walk: 5, fly: 0 });
  });

  it('laisse le déplacement d’une autre action', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 0 });
    guard.used(combatOf(c), { type: 'action', parent: { type: 'character' } }, {});
    c.state.budget = { walk: 30 };
    guard.updated(c, changed);
    expect(c.setFlag).not.toHaveBeenCalled();
  });

  it('ignore hors combat démarré, et une mise à jour sans le budget', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 0 });
    guard.used({ started: false, getCombatantsByActor: () => [c] }, surge, {});
    c.state.budget = { walk: 25 };
    guard.updated(c, changed);
    guard.used(combatOf(c), surge, {});
    guard.updated(c, { flags: { other: {} } });
    expect(c.setFlag).not.toHaveBeenCalled();
  });

  it('attend le temps d’un dialogue d’Advanced Encounters (tour d’un boss)', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 0 });
    guard.used(combatOf(c), surge, {});
    vi.advanceTimersByTime(20_000);
    c.state.budget = { walk: 25 };
    guard.updated(c, changed);
    expect(c.setFlag).toHaveBeenCalledWith(AE, KEY, { walk: 0 });
  });

  it('lâche dès qu’Advanced Encounters note l’action sans toucher au budget', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 0 });
    guard.used(combatOf(c), surge, {});
    guard.updated(c, { flags: { [AE]: { actionsUsed: [] } } });
    c.state.budget = { walk: 30 };
    guard.updated(c, changed);
    expect(c.setFlag).not.toHaveBeenCalled();
  });

  it('l’action suivante, qui n’est pas une surge, garde son déplacement', () => {
    const guard = createSurgeGuard();
    const c = fakeCombatant({ walk: 0 });
    guard.used(combatOf(c), surge, {});
    guard.used(combatOf(c), { type: 'action', parent: { type: 'character' } }, {});
    c.state.budget = { walk: 30 };
    guard.updated(c, changed);
    expect(c.setFlag).not.toHaveBeenCalled();
  });

  it('n’attend pas indéfiniment : après le délai, un ajout plus tardif reste', () => {
    const guard = createSurgeGuard(1000);
    const c = fakeCombatant({ walk: 0 });
    guard.used(combatOf(c), surge, {});
    vi.advanceTimersByTime(1001);
    c.state.budget = { walk: 30 };
    guard.updated(c, changed);
    expect(c.setFlag).not.toHaveBeenCalled();
  });
});

describe('garde des surges avec le fork d’Advanced Encounters', () => {
  const fork = { api: { registerMovement: () => undefined } };

  it('reconnaît le fork à son API, pas l’amont ni un module absent', () => {
    expect(encountersRegistersMovement({ get: () => fork })).toBe(true);
    expect(encountersRegistersMovement({ get: () => ({ api: {} }) })).toBe(false);
    expect(encountersRegistersMovement({ get: () => ({}) })).toBe(false);
    expect(encountersRegistersMovement({ get: () => undefined })).toBe(false);
    expect(encountersRegistersMovement(undefined)).toBe(false);
  });

  it('laisse le déplacement d’une surge de la liste du fork', () => {
    const combatant = fakeCombatant({ walk: 0 });
    const guard = createSurgeGuard(GUARD_WINDOW, () => false);
    guard.used(combatOf(combatant), surge, {});
    combatant.state.budget = { walk: 25 };
    guard.updated(combatant, changed);
    expect(combatant.setFlag).not.toHaveBeenCalled();
    expect(combatant.state.budget).toEqual({ walk: 25 });
  });

  it('décide à chaque usage : le fork peut se déclarer après la garde', () => {
    let forkReady = false;
    const combatant = fakeCombatant({ walk: 0 });
    const guard = createSurgeGuard(GUARD_WINDOW, () => !forkReady);
    forkReady = true;
    guard.used(combatOf(combatant), surge, {});
    combatant.state.budget = { walk: 25 };
    guard.updated(combatant, changed);
    expect(combatant.setFlag).not.toHaveBeenCalled();
  });
});
