import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerArgon } from '../src/argon/register';
import { fakeActor } from './fake-actor';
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
      // Les macros dérivent de celles d'Argon, les autres panneaux du panneau d'action.
      ...panels.map((panel) => [
        panel,
        panel.name === 'CosmereMacroPanel' ? ARGON.PREFAB.MacroPanel : ARGON.MAIN.ActionPanel,
      ]),
      [declared(coreHud.defineButtonHud), ARGON.ButtonHud],
      [declared(coreHud.defineMovementHud), ARGON.MovementHud],
    ];
    for (const [ours, theirs] of pairs) expect(Object.getPrototypeOf(ours)).toBe(theirs);
    // Le tour, les frappes, six coûts, puis les macros d'Argon.
    expect(panels.map((panel) => panel.name)).toEqual([
      'CosmereTurnPanel',
      'CosmereStrikePanel',
      'CosmereActionPanelAct1',
      'CosmereActionPanelAct2',
      'CosmereActionPanelAct3',
      'CosmereActionPanelFree',
      'CosmereActionPanelReaction',
      'CosmereActionPanelSpecial',
      'CosmereMacroPanel',
    ]);
  });

  it('marque le panneau des macros dès son premier rendu', () => {
    const coreHud = fakeCoreHud();
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const panels = coreHud.defineMainPanels.mock.calls[0]?.[0] as unknown as (new () => {
      classes: string[];
    })[];

    const Macro = panels[panels.length - 1]!;
    expect(new Macro().classes).toEqual(['actions-container', 'cosmere-macro-panel']);
  });

  it('met le bouton pack à côté de la valise, seulement sans pack', async () => {
    const coreHud = fakeCoreHud();
    vi.stubGlobal('game', {
      i18n: { localize: (key: string) => key },
      user: { isGM: true },
      settings: {
        get: (_module: string, key: string) => (key === 'hiddenActions' ? { a: ['x'] } : true),
      },
    });
    vi.stubGlobal('canvas', undefined);

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      _getButtons(): Promise<{ id: string; label: string }[]>;
    };
    const actor = { uuid: 'a', type: 'adversary', isOwner: true, items: [], actions: [] };
    Object.defineProperty(portrait, 'actor', { value: actor });

    expect((await portrait._getButtons()).map(({ id }) => id)).toEqual([
      'open-sheet',
      'action-pack',
      'restore-actions',
      'toggle-minimize',
    ]);
  });

  it('vide le tiroir sans acteur (HUD fermé)', () => {
    const coreHud = fakeCoreHud();
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const drawer = new (declared(coreHud.defineDrawerPanel))();
    Object.defineProperty(drawer, 'actor', { value: null });

    expect(drawer.categories).toEqual([]);
  });

  it('ne déplie pas le tiroir une fois le HUD fermé', () => {
    const coreHud = fakeCoreHud();
    // Argon y lit `ui.ARGON.element`, nul une fois le HUD fermé.
    const parent = vi.spyOn(coreHud.ARGON.DRAWER.DrawerPanel.prototype, '_expandPanel');
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const drawer = new (declared(coreHud.defineDrawerPanel))() as unknown as {
      _expandPanel(index: number): void;
    };
    Object.defineProperty(drawer, 'actor', { value: null });

    drawer._expandPanel(0);

    expect(parent).not.toHaveBeenCalled();
  });

  it('laisse le portrait vide sans acteur, sans lire celui d’Argon', async () => {
    const coreHud = fakeCoreHud();
    // Comme Argon : `get name` lit l'acteur.
    const parent = vi
      .spyOn(coreHud.ARGON.PORTRAIT.PortraitPanel.prototype, 'getData')
      .mockRejectedValue(new TypeError("Cannot read properties of null (reading 'name')"));
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      getData(): Promise<object>;
      getEffects(): Promise<unknown[]>;
      _getButtons(): Promise<unknown[]>;
    };
    Object.defineProperty(portrait, 'actor', { value: null });

    expect(await portrait.getData()).toEqual({});
    expect(await portrait.getEffects()).toEqual([]);
    expect(await portrait._getButtons()).toEqual([]);
    expect(parent).not.toHaveBeenCalled();
  });

  it('montre les états sans durée, que Foundry 14 ne dit plus temporaires', async () => {
    const coreHud = fakeCoreHud();
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const enrichHTML = (text: string) => Promise.resolve(`<p>${text}</p>`);
    vi.stubGlobal('foundry', {
      applications: { ux: { TextEditor: { implementation: { enrichHTML } } } },
    });
    const effect = (name: string, options: object) => ({
      name,
      img: `${name}.svg`,
      uuid: `uuid-${name}`,
      description: name,
      active: true,
      isTemporary: false,
      statuses: new Set<string>(),
      ...options,
    });
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      getEffects(): Promise<{ name: string }[]>;
    };
    Object.defineProperty(portrait, 'actor', {
      value: {
        *allApplicableEffects() {
          yield effect('prone', { statuses: new Set(['prone']) });
          yield effect('temporaire', { isTemporary: true });
          yield effect('permanent', {});
          yield effect('inactif', { active: false, statuses: new Set(['stunned']) });
        },
      },
    });

    const effects = await portrait.getEffects();
    expect(effects.map(({ name }) => name)).toEqual(['prone', 'temporaire']);
    expect(effects[0]).toEqual({
      name: 'prone',
      img: 'prone.svg',
      uuid: 'uuid-prone',
      tooltip: '<p>prone</p>',
    });
  });

  it('supporte la fermeture du HUD pendant que le portrait se prépare', async () => {
    const coreHud = fakeCoreHud();
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    vi.stubGlobal('CONFIG', { COSMERE: { injury: { types: {} } } });
    vi.stubGlobal('game', { i18n: { localize: String, format: String } });
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      getData(): Promise<object>;
    };
    let actor: object | null = fakeActor();
    Object.defineProperty(portrait, 'actor', { get: () => actor });

    const data = portrait.getData();
    actor = null;

    expect(await data).toMatchObject({ name: 'nom', image: 'image.webp' });
  });

  it('n’offre pas de repos sans acteur', async () => {
    const coreHud = fakeCoreHud();
    vi.stubGlobal('game', { combats: [] });
    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const rest = new (declared(coreHud.defineButtonHud))() as unknown as {
      visible: boolean;
      _getButtons(): Promise<unknown[]>;
    };
    Object.defineProperty(rest, 'actor', { value: null });

    expect(rest.visible).toBe(false);
    expect(await rest._getButtons()).toEqual([]);
  });

  it('titre le tiroir', () => {
    const coreHud = fakeCoreHud();

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');

    const drawer = new (declared(coreHud.defineDrawerPanel))();
    expect(drawer.title).toBe('cosmere-encounter-hud.drawer.title');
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
  });

  it('donne au portrait notre gabarit, la fiche et la réduction, sans initiative', async () => {
    const coreHud = fakeCoreHud();
    const render = vi.fn();
    const toggleMinimize = vi.fn();
    vi.stubGlobal('game', {
      i18n: { localize: (key: string) => key },
      settings: { get: () => false },
    });
    vi.stubGlobal('ui', { ARGON: { toggleMinimize } });

    registerArgon(asCoreHud(coreHud), 'cosmere-rpg');
    const portrait = new (declared(coreHud.definePortraitPanel))() as unknown as {
      template: string;
      effectClass: new () => object;
      actor: object;
      _getButtons(): Promise<{ id: string; label: string; onClick(): void }[]>;
    };
    // Un pack déjà là : pas de bouton de pack.
    Object.defineProperty(portrait, 'actor', {
      value: { sheet: { render }, items: [{ system: { id: 'common-actions-pack' } }], actions: [] },
    });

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
