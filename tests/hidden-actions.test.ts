import { describe, expect, it } from 'vitest';
import { hiddenOf, hide, restore, visibleActions } from '../src/actions/hidden';

describe('actions masquées', () => {
  it('masque une action de l’acteur, sans doublon', () => {
    const once = hide({}, 'Actor.a', 'x');
    expect(hiddenOf(once, 'Actor.a')).toEqual(['x']);
    expect(hide(once, 'Actor.a', 'x')).toEqual(once);
    expect(hiddenOf(hide(once, 'Actor.a', 'y'), 'Actor.a')).toEqual(['x', 'y']);
  });

  it('ne touche pas aux autres acteurs ni à la valeur d’origine', () => {
    const base = { 'Actor.b': ['z'] };
    const next = hide(base, 'Actor.a', 'x');
    expect(base).toEqual({ 'Actor.b': ['z'] });
    expect(hiddenOf(next, 'Actor.b')).toEqual(['z']);
  });

  it('rétablit toutes les actions masquées de l’acteur', () => {
    const map = hide(hide({ 'Actor.b': ['z'] }, 'Actor.a', 'x'), 'Actor.a', 'y');
    expect(restore(map, 'Actor.a')).toEqual({ 'Actor.b': ['z'] });
  });

  it('filtre les actions masquées', () => {
    const actions = [{ id: 'x' }, { id: 'y' }, { id: 'w' }];
    expect(visibleActions(actions, ['x', 'w'])).toEqual([{ id: 'y' }]);
  });

  it('tolère une valeur de réglage abîmée', () => {
    expect(hiddenOf(null as never, 'Actor.a')).toEqual([]);
    expect(hiddenOf({ 'Actor.a': 'oops' } as never, 'Actor.a')).toEqual([]);
  });
});
