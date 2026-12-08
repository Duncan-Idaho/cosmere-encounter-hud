import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerRefreshHooks } from '../src/argon/refresh';

function setup() {
  const actor = {};
  const refresh = vi.fn();
  const updateSidePortraitHuds = vi.fn();
  const redraw = vi.fn();
  type Callback = (document: object, changes?: object) => void;
  const hooks = new Map<string, Callback>();
  vi.stubGlobal('Hooks', {
    on: (name: string, callback: Callback) => hooks.set(name, callback),
  });
  vi.stubGlobal('ui', {
    ARGON: {
      _actor: actor,
      components: { portrait: { refresh } },
      updateSidePortraitHuds,
      refresh: redraw,
    },
  });
  registerRefreshHooks();
  const emit = (name: string, document: object, changes?: object) =>
    hooks.get(name)!(document, changes);
  return { actor, refresh, redraw, updateSidePortraitHuds, emit };
}

afterEach(() => vi.unstubAllGlobals());

describe('registerRefreshHooks', () => {
  it("redessine le portrait quand une voie ou une blessure de l'acteur change", () => {
    const { actor, refresh, emit } = setup();

    emit('updateItem', { parent: actor, type: 'injury' });
    emit('updateItem', { parent: actor, type: 'path' });
    emit('updateItem', { parent: actor, type: 'weapon' });
    emit('updateItem', { parent: {}, type: 'injury' });

    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("redessine le portrait pour un effet porté par un objet de l'acteur", () => {
    const { actor, refresh, emit } = setup();

    emit('createActiveEffect', { parent: { parent: actor } });
    emit('deleteActiveEffect', { parent: { parent: {} } });
    // Effet de l'acteur lui-même : Argon s'en charge.
    emit('updateActiveEffect', { parent: actor });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("redessine le HUD quand l'équipement de l'acteur affiché change", () => {
    const { actor, redraw, emit } = setup();

    emit('updateItem', { parent: actor }, { system: { equipped: true } });
    emit('updateItem', { parent: actor }, { system: { equip: { hand: 'off_hand' } } });
    emit('updateItem', { parent: actor }, { name: 'Épée' });
    emit('updateItem', { parent: {} }, { system: { equipped: true } });

    expect(redraw).toHaveBeenCalledTimes(2);
  });

  it('revoit les repos quand un combattant arrive ou part', () => {
    const { updateSidePortraitHuds, emit } = setup();

    emit('createCombatant', {});
    emit('deleteCombatant', {});

    expect(updateSidePortraitHuds).toHaveBeenCalledTimes(2);
  });
});
