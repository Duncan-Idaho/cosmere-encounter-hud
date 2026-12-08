import { describe, expect, it } from 'vitest';
import { belongsTo } from '../src/argon/refresh';

describe('belongsTo : objets dont le changement redessine le HUD', () => {
  const actor = { parent: null };
  const weapon = { parent: actor };
  const nested = { parent: weapon };

  it('reconnaît un objet de l’acteur, même contenu dans un autre', () => {
    expect(belongsTo(weapon, actor)).toBe(true);
    expect(belongsTo(nested, actor)).toBe(true);
  });

  it('ignore les autres objets et le HUD fermé', () => {
    expect(belongsTo(nested, {})).toBe(false);
    expect(belongsTo({ parent: null }, actor)).toBe(false);
    expect(belongsTo({ parent: null }, null)).toBe(false);
  });
});
