import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdsStance, watchStance } from '../src/argon/stance';
import { fakeAction } from './fake-action';
import { fakeCes, modulesWith } from './fake-ces';

const world = (stance: string | null) =>
  vi.stubGlobal('game', { modules: modulesWith(fakeCes({ stance })) });
const button = (id: string | undefined, isOwner = true) => ({
  actor: { isOwner },
  item: fakeAction({ system: { id } }),
});

afterEach(() => vi.unstubAllGlobals());

describe('la posture tenue', () => {
  it('se reconnaît à l’identifiant que donne le socle, avec ou sans tirets', () => {
    world('essai-posture');
    expect(holdsStance(button('essai-posture'))).toBe(true);
    expect(holdsStance(button('essaiposture'))).toBe(true);
    expect(holdsStance(button('autre-posture'))).toBe(false);
    expect(holdsStance(button(undefined))).toBe(false);
  });

  it('ne marque rien sans posture, ni chez qui ne possède pas le personnage', () => {
    world(null);
    expect(holdsStance(button('essai-posture'))).toBe(false);
    world('essai-posture');
    expect(holdsStance(button('essai-posture', false))).toBe(false);
    expect(holdsStance({ ...button('essai-posture'), actor: null })).toBe(false);
  });

  it('se relit quand l’acteur affiché change, tiroirs +N compris', () => {
    const on = vi.fn();
    const [bar, drawer] = [{ applyGrayed: vi.fn() }, { applyGrayed: vi.fn() }];
    const actor = {};
    vi.stubGlobal('Hooks', { on });
    vi.stubGlobal('ui', {
      ARGON: { _actor: actor, components: { main: [{ buttons: [bar], drawerButtons: [drawer] }] } },
    });
    watchStance();
    const [name, update] = on.mock.calls[0] as [string, (actor: object) => void];
    expect(name).toBe('updateActor');
    update({});
    expect(bar.applyGrayed).not.toHaveBeenCalled();
    update(actor);
    expect(bar.applyGrayed).toHaveBeenCalledOnce();
    expect(drawer.applyGrayed).toHaveBeenCalledOnce();
  });
});
