import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerRefreshHooks } from '../src/argon/refresh';

function setup() {
  const actor = {};
  const refresh = vi.fn();
  const redraw = vi.fn();
  const updateSidePortraitHuds = vi.fn();
  const hooks = new Map<string, (document: object) => void>();
  vi.stubGlobal('Hooks', {
    on: (name: string, callback: (document: object) => void) => hooks.set(name, callback),
  });
  vi.stubGlobal('ui', {
    ARGON: {
      _actor: actor,
      refresh: redraw,
      components: { portrait: { refresh } },
      updateSidePortraitHuds,
    },
  });
  registerRefreshHooks();
  const emit = (name: string, document: object) => hooks.get(name)!(document);
  return { actor, refresh, redraw, updateSidePortraitHuds, emit };
}

afterEach(() => vi.unstubAllGlobals());

describe('registerRefreshHooks', () => {
  it("redessine le HUD quand un objet de l'acteur change, même contenu dans un autre", () => {
    const { actor, redraw, emit } = setup();

    emit('updateItem', { parent: actor });
    emit('createItem', { parent: { parent: actor } });
    emit('deleteItem', { parent: { parent: actor } });
    emit('updateItem', { parent: {} });
    emit('updateItem', { parent: null });

    expect(redraw).toHaveBeenCalledTimes(3);
  });

  it("redessine le portrait pour un effet porté par un objet de l'acteur", () => {
    const { actor, refresh, emit } = setup();

    emit('createActiveEffect', { parent: { parent: actor } });
    emit('deleteActiveEffect', { parent: { parent: {} } });
    // Effet de l'acteur lui-même : Argon s'en charge.
    emit('updateActiveEffect', { parent: actor });

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('revoit les repos quand un combattant arrive ou part', () => {
    const { updateSidePortraitHuds, emit } = setup();

    emit('createCombatant', {});
    emit('deleteCombatant', {});

    expect(updateSidePortraitHuds).toHaveBeenCalledTimes(2);
  });
});
