import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerArgon } from '../src/argon/register';
import { asCoreHud, fakeCoreHud } from './fake-argon';

/** La classe déclarée, qui doit hériter directement de celle d'Argon (gabarit déduit du parent). */
function declared(mock: { mock: { calls: unknown[][] } }) {
  return mock.mock.calls[0]?.[0] as new () => Record<string, unknown>;
}

const hooks = { on: vi.fn() };
beforeEach(() => {
  hooks.on.mockClear();
  vi.stubGlobal('Hooks', hooks);
});
afterEach(() => vi.unstubAllGlobals());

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
      [panels[0], ARGON.MAIN.ActionPanel],
      [panels[1], ARGON.MAIN.ActionPanel],
      [panels[2], ARGON.MAIN.ActionPanel],
      [declared(coreHud.defineButtonHud), ARGON.ButtonHud],
    ];
    for (const [ours, theirs] of pairs) expect(Object.getPrototypeOf(ours)).toBe(theirs);
    expect(panels).toHaveLength(3);
  });

  it('déclare un tiroir et un panneau vides', async () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    const drawer = new (declared(coreHud.defineDrawerPanel))();
    expect(drawer.categories).toEqual([]);
    expect(drawer.title).toBe('cosmere-encounter-hud.drawer.title');
    const [, Panel] = coreHud.defineMainPanels.mock.calls[0]?.[0] as (new () => {
      label: string;
      _getButtons(): Promise<unknown[]>;
    })[];
    const panel = new Panel!();
    expect(panel.label).toBe('cosmere-encounter-hud.panel.actions');
    await expect(panel._getButtons()).resolves.toEqual([]);
  });

  it('suit le combat et les combattants (F5)', () => {
    registerArgon(asCoreHud(fakeCoreHud()), 'cosmere-rpg');

    expect(hooks.on.mock.calls.map(([name]) => name)).toEqual(
      expect.arrayContaining(['updateCombat', 'updateCombatant', 'deleteCombat']),
    );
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

  it('donne au portrait notre gabarit, la fiche et la réduction, sans initiative', async () => {
    const coreHud = fakeCoreHud();
    const render = vi.fn();
    const toggleMinimize = vi.fn();
    vi.stubGlobal('game', { i18n: { localize: (key: string) => key } });
    vi.stubGlobal('ui', { ARGON: { toggleMinimize } });

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      template: string;
      effectClass: new () => object;
      actor: object;
      _getButtons(): Promise<{ id: string; label: string; onClick(): void }[]>;
    };
    Object.defineProperty(portrait, 'actor', { value: { sheet: { render } } });

    expect(portrait.template).toBe('modules/cosmere-encounter-hud/templates/portrait.hbs');
    expect(Object.getPrototypeOf(portrait.effectClass)).toBe(coreHud.ARGON.PORTRAIT.Effect);
    const buttons = await portrait._getButtons();
    expect(buttons.map(({ id, label }) => [id, label])).toEqual([
      ['open-sheet', 'cosmere-encounter-hud.portrait.sheet'],
      ['toggle-minimize', 'cosmere-encounter-hud.portrait.minimize'],
    ]);
    buttons[0]!.onClick();
    expect(render).toHaveBeenCalledWith(true);
    buttons[1]!.onClick();
    expect(toggleMinimize).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
