import { describe, expect, it } from 'vitest';
import { registerArgon } from '../src/argon/register';
import { asCoreHud, fakeCoreHud } from './fake-argon';

/** La classe déclarée, qui doit hériter directement de celle d'Argon (gabarit déduit du parent). */
function declared(mock: { mock: { calls: unknown[][] } }) {
  return mock.mock.calls[0]?.[0] as new () => Record<string, unknown>;
}

describe('registerArgon', () => {
  it('ne déclare rien dans un autre système', () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'dnd5e');

    expect(coreHud.definePortraitPanel).not.toHaveBeenCalled();
    expect(coreHud.defineSupportedActorTypes).not.toHaveBeenCalled();
  });

  it('déclare les personnages et les adversaires', () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    expect(coreHud.defineSupportedActorTypes).toHaveBeenCalledWith(['character', 'adversary']);
  });

  it("déclare des sous-classes directes de celles d'Argon", () => {
    const coreHud = fakeCoreHud();
    const { ARGON } = coreHud;

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    const panels = coreHud.defineMainPanels.mock.calls[0]?.[0] as (new () => object)[];
    const pairs = [
      [declared(coreHud.definePortraitPanel), ARGON.PORTRAIT.PortraitPanel],
      [declared(coreHud.defineDrawerPanel), ARGON.DRAWER.DrawerPanel],
      [declared(coreHud.defineWeaponSets), ARGON.WeaponSets],
      ...panels.slice(0, -1).map((panel) => [panel, ARGON.MAIN.ActionPanel]),
    ];
    for (const [ours, theirs] of pairs) expect(Object.getPrototypeOf(ours)).toBe(theirs);
    // Six coûts, le pack d'actions, puis les macros d'Argon.
    expect(panels).toHaveLength(8);
    expect(panels.at(-1)).toBe(ARGON.PREFAB.MacroPanel);
  });

  it('déclare un tiroir vide', () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    const drawer = new (declared(coreHud.defineDrawerPanel))();
    expect(drawer.categories).toEqual([]);
    expect(drawer.title).toBe('cosmere-encounter-hud.drawer.title');
  });

  it("évite les erreurs d'Argon sur les composants non écrits", async () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    // La classe de base journalise une erreur à chaque rendu.
    const sets = new (declared(coreHud.defineWeaponSets))();
    await expect((sets._onSetChange as () => Promise<void>)()).resolves.toBeUndefined();
    // Le déplacement de base affiche « NaN » : retiré tant qu'il n'est pas écrit.
    expect(coreHud.defineMovementHud).toHaveBeenCalledWith(null);
  });
});
