import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDrawerPanel, stateTextSize, watchDrawer } from '../src/argon/drawer';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { fakeActor, fakeConfig, localize } from './fake-cosmere';
import { fakeCes, modulesWith } from './fake-ces';

interface Cell {
  label: string;
  onClick: () => unknown;
}
interface Category {
  gridCols: string;
  captions: { label: string }[];
  buttons: { cells: Cell[]; interceptDialogs: boolean }[];
}

beforeEach(() => {
  vi.stubGlobal('CONFIG', { COSMERE: fakeConfig() });
  vi.stubGlobal('game', { i18n: { localize } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function drawer(actor: object) {
  const Panel = createDrawerPanel(asCoreHud(fakeCoreHud()).ARGON.DRAWER);
  const panel = new Panel();
  Object.defineProperty(panel, 'actor', { value: actor });
  return panel.categories as Category[];
}

describe('tiroir des compétences', () => {
  it('a une catégorie par groupe et des rangées de six au plus', () => {
    const categories = drawer(fakeActor({ unlocked: ['grv'] }));

    expect(categories.map((category) => category.captions[0]?.label)).toEqual([
      'GROUP.phy',
      'GROUP.cog',
      'GROUP.spi',
      'cosmere-encounter-hud.skills.surges',
      // La rangée du dé d'intrigue, sans titre.
      undefined,
    ]);
    expect(categories[0]?.gridCols).toBe('repeat(6, 1fr)');
    expect(categories[0]?.buttons).toHaveLength(1);
    expect(categories[0]?.buttons[0]?.cells).toHaveLength(2);
  });

  it('affiche icône, modificateur et calcul, rang 0 grisé', () => {
    const [agility, athletics] = drawer(fakeActor())[0]!.buttons[0]!.cells;

    expect(agility?.label).toContain('ceh-untrained');
    expect(athletics?.label).not.toContain('ceh-untrained');
    expect(athletics?.label).toContain('data-skill="ath"');
    expect(athletics?.label).toContain('+5');
    expect(athletics?.label).toContain('data-tooltip-text="SKILL.ath : ATTR.str 2');
    expect(athletics?.label).toContain('aria-label="SKILL.ath : ');
  });

  it('distingue une icône du module de l’icône de repli Font Awesome', () => {
    const config = fakeConfig();
    config.skills.lwp = config.skills.agi!;
    config.skills.xyz = config.skills.agi!;
    vi.stubGlobal('CONFIG', { COSMERE: config });
    const actor = fakeActor();
    actor.system.skills.lwp = actor.system.skills.agi!;
    actor.system.skills.xyz = actor.system.skills.agi!;

    const labels = drawer(actor)[0]!.buttons[0]!.cells.map((cell) => cell.label);
    const knife = labels.find((label) => label.includes('data-skill="lwp"'));
    const unknown = labels.find((label) => label.includes('data-skill="xyz"'));

    expect(knife).toContain('<i class="ceh-icon-stiletto" inert></i>');
    expect(unknown).toContain('<i class="fa-solid fa-star" inert></i>');
  });

  it('échappe les textes placés dans le HTML', () => {
    const actor = fakeActor();
    vi.stubGlobal('game', { i18n: { localize: (key: string) => `"<${key}>"` } });

    const [cell] = drawer(actor)[0]!.buttons[0]!.cells;

    expect(cell?.label).not.toContain('"<');
    expect(cell?.label).toContain('&quot;&lt;SKILL.');
  });

  it('lance le jet de la compétence au clic, sans déplacer de fenêtre', () => {
    const rollSkill = vi.fn();
    const actor = Object.assign(fakeActor(), { rollSkill });

    const button = drawer(actor)[0]!.buttons[0]!;
    button.cells[1]!.onClick();

    expect(rollSkill).toHaveBeenCalledWith('ath');
    expect(button.interceptDialogs).toBe(false);
  });
});

describe('dé d’intrigue seul', () => {
  function setup(token: object | null) {
    const toMessage = vi.fn();
    const formulas: string[] = [];
    vi.stubGlobal(
      'Roll',
      class {
        constructor(formula: string) {
          formulas.push(formula);
        }
        toMessage = toMessage;
      },
    );
    vi.stubGlobal('ChatMessage', { getSpeaker: (options: object) => options });
    vi.stubGlobal('ui', { ARGON: { _token: token } });
    const rollSkill = vi.fn();
    const actor = Object.assign(fakeActor(), { rollSkill });
    const button = drawer(actor).at(-1)!.buttons[0]!;
    return { actor, button, toMessage, formulas, rollSkill };
  }

  it('est une rangée à part, sans modificateur', () => {
    const { button } = setup(null);
    const [cell] = button.cells;

    expect(button.cells).toHaveLength(1);
    expect(button.interceptDialogs).toBe(false);
    expect(cell?.label).toContain('ceh-plot-die');
    expect(cell?.label).toContain('data-tooltip-text="cosmere-encounter-hud.plotDie.hint"');
    expect(cell?.label).toContain('cosmere-encounter-hud.plotDie.name');
    expect(cell?.label).not.toContain('ceh-skill');
  });

  it('lance 1dp au nom de l’acteur et de son jeton, sans imposer de mode de jet', async () => {
    const document = {};
    const { actor, button, toMessage, formulas, rollSkill } = setup({ document });

    button.cells[0]!.onClick();
    await vi.waitFor(() => expect(toMessage).toHaveBeenCalled());

    expect(formulas).toEqual(['1dp']);
    expect(toMessage.mock.calls[0]).toEqual([
      { speaker: { actor, token: document }, flavor: 'cosmere-encounter-hud.plotDie.name' },
    ]);
    expect(rollSkill).not.toHaveBeenCalled();
  });

  it('se lance sans jeton', async () => {
    const { actor, button, toMessage } = setup(null);

    button.cells[0]!.onClick();
    await vi.waitFor(() => expect(toMessage).toHaveBeenCalled());

    expect(toMessage.mock.calls[0]![0]).toMatchObject({ speaker: { actor, token: undefined } });
  });
});

describe('watchDrawer', () => {
  function setup() {
    vi.useFakeTimers();
    const hooks = new Map<string, (document: object) => void>();
    vi.stubGlobal('Hooks', {
      on: (name: string, callback: (document: object) => void) => hooks.set(name, callback),
    });
    const actor = {};
    const render = vi.fn();
    const argon = { _actor: actor as object | null, components: { drawer: { render } } };
    vi.stubGlobal('ui', { ARGON: argon });
    watchDrawer();
    const emit = (name: string, document: object) => {
      hooks.get(name)!(document);
      vi.runAllTimers();
    };
    return { hooks, actor, render, argon, emit };
  }

  it('redessine le tiroir quand l’acteur affiché change', () => {
    const { actor, render, emit } = setup();

    emit('updateActor', {});
    expect(render).not.toHaveBeenCalled();
    emit('updateActor', actor);
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('suit ses objets et ses effets, y compris ceux d’un objet', () => {
    const { actor, render, emit } = setup();

    for (const kind of ['Item', 'ActiveEffect']) {
      for (const verb of ['create', 'update', 'delete']) emit(`${verb}${kind}`, { parent: actor });
    }
    emit('updateActiveEffect', { parent: { parent: actor } });
    expect(render).toHaveBeenCalledTimes(7);

    emit('updateItem', { parent: {} });
    emit('updateItem', { parent: null });
    expect(render).toHaveBeenCalledTimes(7);
  });

  it('regroupe des changements rapprochés', () => {
    const { hooks, actor, render } = setup();

    hooks.get('updateActor')!(actor);
    hooks.get('updateActor')!(actor);
    vi.runAllTimers();

    expect(render).toHaveBeenCalledTimes(1);
  });

  it('ne fait rien sans HUD ouvert', () => {
    const { render, argon, emit } = setup();
    argon._actor = null;

    emit('updateItem', { parent: null });

    expect(render).not.toHaveBeenCalled();
  });
});

describe('hauteur du tiroir ouvert', () => {
  /** Un tiroir dont la barre d'onglets est à `top` pixels d'écran, le HUD à l'échelle `scale`. */
  function open({
    top = 400,
    scale = 0.5,
    offsetHeight = 40,
    maxHeight = '313px',
    closed = 0,
    states = 0,
    setProperty = vi.fn(),
  }) {
    const panel = {
      style: { maxHeight, setProperty },
      querySelectorAll: () => Array.from({ length: states }),
    };
    // Onglets fermés avant celui qui est ouvert (Argon 5 et 6 : compétences, puis états).
    const panels = [
      ...Array.from({ length: closed }, () => ({ style: { maxHeight: '0px' } })),
      panel,
    ];
    const toggle = {
      offsetHeight,
      getBoundingClientRect: () => ({ top, height: offsetHeight * scale }),
    };
    const Panel = createDrawerPanel(asCoreHud(fakeCoreHud()).ARGON.DRAWER);
    const drawerPanel = new Panel();
    Object.defineProperty(drawerPanel, 'actor', { value: fakeActor() });
    Object.defineProperty(drawerPanel, 'element', {
      value: {
        querySelector: (selector: string) => (selector === '.ability-toggle' ? toggle : null),
        querySelectorAll: () => panels,
      },
    });
    drawerPanel._expandPanel(0);
    return panel.style.maxHeight;
  }

  it('prend toute la place au-dessus des onglets, à l’échelle du HUD', () => {
    expect(open({ top: 400, scale: 0.5 })).toBe('792px');
    expect(open({ top: 340, scale: 1 })).toBe('332px');
  });

  it('laisse un tiroir fermé fermé, et la valeur d’Argon sans mise en page', () => {
    expect(open({ maxHeight: '0px' })).toBe('0px');
    expect(open({ offsetHeight: 0 })).toBe('313px');
  });

  it('ajuste l’onglet ouvert, pas le premier', () => {
    expect(open({ top: 400, scale: 0.5, closed: 1 })).toBe('792px');
  });

  it('agrandit le texte de l’onglet des états selon la place, pas celui des compétences', () => {
    const setProperty = vi.fn();
    open({ top: 597, scale: 0.384, setProperty });
    expect(setProperty).not.toHaveBeenCalled();
    open({ top: 597, scale: 0.384, states: 23, setProperty });
    expect(setProperty).toHaveBeenCalledWith('--ceh-state-text', '28px');
  });

  it('garde tous les états sans défilement, jamais sous la taille d’Argon', () => {
    // 768 px de haut, échelle manuelle de 0,5.
    const size = stateTextSize(1080, 23);
    expect(size).toBeGreaterThan(16);
    expect(size).toBeLessThan(28);
    expect(50 + 23 * (1.65 * size + 4.2)).toBeLessThanOrEqual(1080);
    expect(stateTextSize(500, 23)).toBe(16);
  });
});

describe('onglet des états (Argon 5 et 6)', () => {
  it('lit le niveau d’Épuisé et le change par l’acteur', async () => {
    vi.stubGlobal('CONFIG', {
      COSMERE: { ...fakeConfig(), statuses: { exhausted: { stackable: true } } },
    });
    const ces = fakeCes();
    vi.stubGlobal('game', { i18n: { localize }, modules: modulesWith(ces) });
    const effect = {
      statuses: new Set(['exhausted']),
      stacks: 2,
      isCondition: true,
      uuid: 'Effect.x',
    };
    const actor = {
      statuses: new Set(['exhausted']),
      appliedEffects: [effect],
      toggleStatusEffect: vi.fn(),
    };
    const Panel = createDrawerPanel(asCoreHud(fakeCoreHud()).ARGON.DRAWER);
    const panel = new Panel() as unknown as {
      getConditionLevel(status: { id: string }): { value: number } | null;
      changeCondition(status: { id: string }, delta: number): Promise<void>;
    };
    Object.defineProperty(panel, 'actor', { value: actor });

    expect(Number(panel.getConditionLevel({ id: 'exhausted' })!.value)).toBe(2);
    await panel.changeCondition({ id: 'exhausted' }, -1);
    expect(ces.states.remove).toHaveBeenCalledWith(actor, 'Effect.x', { levels: 1 });
  });

  it('ne fait rien sans acteur : rendu fini après la fermeture du HUD', async () => {
    const Panel = createDrawerPanel(asCoreHud(fakeCoreHud()).ARGON.DRAWER);
    const panel = new Panel() as unknown as {
      getConditionLevel(status: { id: string }): { value: number } | null;
      changeCondition(status: { id: string }, delta: number): Promise<void>;
    };
    Object.defineProperty(panel, 'actor', { value: null });

    vi.stubGlobal('CONFIG', {
      COSMERE: { ...fakeConfig(), statuses: { exhausted: { stackable: true } } },
    });

    expect(panel.getConditionLevel({ id: 'exhausted' })).toBeNull();
    await expect(panel.changeCondition({ id: 'exhausted' }, 1)).resolves.toBeUndefined();
  });
});
