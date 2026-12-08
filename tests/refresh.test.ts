import { describe, expect, it } from 'vitest';
import { belongsTo } from '../src/argon/refresh';

describe('belongsTo : objets dont le changement redessine le HUD', () => {
  const actor = { documentName: 'Actor', parent: null };
  const weapon = { documentName: 'Item', parent: actor };
  const nested = { documentName: 'Item', parent: weapon };

  it('reconnaît un objet de l’acteur, même contenu dans un autre', () => {
    expect(belongsTo(weapon, actor)).toBe(true);
    expect(belongsTo(nested, actor)).toBe(true);
  });

  it('ignore les autres objets et le HUD fermé', () => {
    expect(belongsTo(nested, { documentName: 'Actor' })).toBe(false);
    expect(belongsTo({ documentName: 'Item', parent: null }, actor)).toBe(false);
    expect(belongsTo({ documentName: 'Item', parent: null }, null)).toBe(false);
  });
});
