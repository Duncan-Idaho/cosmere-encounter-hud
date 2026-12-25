import { afterEach, describe, expect, it, vi } from 'vitest';
import { standUp } from '../src/conditions/stand-up';
import { fakeCes, modulesWith } from './fake-ces';

const actor = { uuid: 'Actor.a' };
const action = { uuid: 'Actor.a.Item.up' };

function world({ mode = 'manual' as 'manual' | 'auto', gm = true } = {}) {
  const ces = fakeCes({ mode });
  const hooks = new Map<number, (item: { uuid: string }) => void>();
  let next = 0;
  vi.stubGlobal('Hooks', {
    on: (_: string, callback: (item: { uuid: string }) => void) => {
      hooks.set(++next, callback);
      return next;
    },
    off: (_: string, id: number) => hooks.delete(id),
  });
  const warn = vi.fn();
  vi.stubGlobal('ui', { notifications: { warn } });
  vi.stubGlobal('game', {
    modules: modulesWith(ces),
    users: { activeGM: gm ? {} : null },
    i18n: { localize: (key: string) => key },
  });
  /** L'usage va au bout : le système annonce l'objet. */
  const used = vi.fn(async () => hooks.forEach((hook) => hook(action)));
  return { ces, warn, used, hooks };
}

afterEach(() => vi.unstubAllGlobals());

describe('« Se relever »', () => {
  it('en manuel, ce clic demande la règle au MJ', async () => {
    const { ces, used, hooks } = world();
    await standUp(actor, action, used);
    expect(used).toHaveBeenCalledOnce();
    expect(ces.rules.run).toHaveBeenCalledExactlyOnceWith({
      rule: 'action.use',
      actor: 'Actor.a',
      data: { item: action.uuid, targets: [] },
    });
    expect(hooks.size).toBe(0);
  });

  it('en auto, le socle agit seul', async () => {
    const { ces, used } = world({ mode: 'auto' });
    await standUp(actor, action, used);
    expect(ces.rules.run).not.toHaveBeenCalled();
  });

  it('refusée (debout, Restrained…), rien n’est joué', async () => {
    const { ces } = world();
    await standUp(actor, action, async () => undefined);
    expect(ces.rules.run).not.toHaveBeenCalled();
  });

  it('sans MJ connecté, la demande quand même : le socle la joue chez qui clique', async () => {
    const { ces, warn, used } = world({ gm: false });
    await standUp(actor, action, used);
    expect(ces.rules.run).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });

  it('deux clics de suite n’utilisent l’action qu’une fois', async () => {
    const { used } = world();
    await Promise.all([standUp(actor, action, used), standUp(actor, action, used)]);
    expect(used).toHaveBeenCalledOnce();
  });
});
