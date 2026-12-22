import { describe, expect, it } from 'vitest';
import { canRest, isInCombat, restButtons } from '../src/portrait/rest';
import { fakeActor } from './fake-actor';

const combat = (started: boolean, ...uuids: string[]) => ({
  started,
  combatants: uuids.map((uuid) => ({ actor: { uuid } })),
});

describe('isInCombat', () => {
  it('est vrai pour un combattant d’un combat démarré', () => {
    expect(isInCombat(fakeActor(), [combat(true, 'Actor.demo')])).toBe(true);
  });

  it('est faux avant le démarrage, pour un autre acteur ou sans combat', () => {
    expect(isInCombat(fakeActor(), [combat(false, 'Actor.demo')])).toBe(false);
    expect(isInCombat(fakeActor(), [combat(true, 'Actor.autre')])).toBe(false);
    expect(isInCombat(fakeActor(), [{ started: true, combatants: [{ actor: null }] }])).toBe(false);
    expect(isInCombat(fakeActor(), [])).toBe(false);
  });
});

describe('canRest', () => {
  it('propose le repos à un personnage hors combat seulement', () => {
    expect(canRest(fakeActor(), [])).toBe(true);
    expect(canRest(fakeActor(), [combat(true, 'Actor.demo')])).toBe(false);
    // Comme la fiche du système : pas de repos pour un adversaire.
    expect(canRest(fakeActor({ type: 'adversary' }), [])).toBe(false);
  });

  it('ne propose rien sans acteur (HUD fermé)', () => {
    expect(canRest(null, [])).toBe(false);
    expect(restButtons(null)).toEqual([]);
  });
});

describe('restButtons', () => {
  it("lance les repos de l'acteur", () => {
    const actor = fakeActor();

    const buttons = restButtons(actor);

    expect(buttons.map(({ label }) => label)).toEqual([
      'cosmere-encounter-hud.rest.short',
      'cosmere-encounter-hud.rest.long',
    ]);
    buttons[0]!.onClick();
    expect(actor.shortRest).toHaveBeenCalledOnce();
    expect(actor.longRest).not.toHaveBeenCalled();
    buttons[1]!.onClick();
    expect(actor.longRest).toHaveBeenCalledOnce();
  });
});
