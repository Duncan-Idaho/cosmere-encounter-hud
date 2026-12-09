import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineActionPanels, defineMoreButton } from '../src/argon/action-panels';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { fakeAction } from './fake-action';

interface Component {
  cosmereCost: string;
  classes: string[];
  label: string;
  icon: string;
  colorScheme: number;
  quantity: number | null;
  item: unknown;
  _getButtons(): Promise<Component[]>;
  _getPanel(): Promise<{ options: { id: string; buttons: Component[] } }>;
  actions: unknown[];
  cost: string;
  _onLeftClick(): Promise<void>;
  _onMouseLeave(): Promise<void>;
  _onTooltipMouseEnter(): Promise<void>;
  getTooltipData(): Promise<unknown>;
}

afterEach(() => vi.unstubAllGlobals());

function panels(actions = [fakeAction()]) {
  const classes = defineActionPanels(asCoreHud(fakeCoreHud()).ARGON);
  const actor = { actions };
  return classes.map((Panel) => {
    const panel = new Panel() as unknown as Component;
    Object.defineProperty(panel, 'actor', { value: actor });
    return panel;
  });
}

async function actionButton(action = fakeAction()) {
  const [panel] = panels([action]);
  const [button] = (await panel!._getButtons()) as [Component];
  const actor = { name: 'Acteur' };
  Object.defineProperty(button, 'actor', { value: actor });
  return { button, actor };
}

function stubFoundry(argon: object = {}) {
  const deactivate = vi.fn();
  vi.stubGlobal('ui', { ARGON: argon });
  vi.stubGlobal('game', {
    tooltip: { deactivate },
    settings: { get: () => false },
    i18n: { localize: (key: string) => key },
  });
  return deactivate;
}

describe('panneaux d’actions', () => {
  it('met les actions d’un coût en boutons directs, teintés, et masque un panneau vide', async () => {
    const reaction = fakeAction({ name: 'Esquiver', cost: { type: 'rea', value: null } });
    const list = panels([reaction]);

    const buttons = await Promise.all(list.map((panel) => panel._getButtons()));

    expect(buttons.map((b) => b.length)).toEqual([0, 0, 0, 0, 1, 0]);
    expect(buttons[4]![0]!.item).toBe(reaction);
    expect(buttons[4]![0]!.colorScheme).toBe(3);
  });

  it('titre chaque panneau une fois, avec la classe de son coût', () => {
    const reaction = panels()[4]!;

    expect(reaction.label).toBe('COSMERE.Actor.ActionCosts.Reaction');
    expect(reaction.cosmereCost).toBe('reaction');
    expect(reaction.classes).toEqual([
      'actions-container',
      'cosmere-cost-panel',
      'cosmere-cost-reaction',
    ]);
  });

  it('range derrière +N les actions qui ne tiennent pas, dans le tiroir d’Argon', async () => {
    const actions = [fakeAction({ name: 'A' }), fakeAction({ name: 'B' })];
    const { MoreButton } = defineMoreButton(asCoreHud(fakeCoreHud()).ARGON);
    const more = new MoreButton() as unknown as Component;
    more.cost = 'act1';
    more.actions = actions;

    expect(more.label).toBe('+2');
    const { options } = await more._getPanel();
    expect(options.id).toBe('cosmere-actions-act1');
    expect(options.buttons.map((b) => b.item)).toEqual(actions);
  });

  it('affiche les utilisations restantes', async () => {
    const used = fakeAction({ system: { resources: { uses: { value: 2, max: 3 } } } });

    expect((await actionButton(used)).button.quantity).toBe(2);
    expect((await actionButton()).button.quantity).toBeNull();
  });

  it('utilise l’action pour l’acteur affiché, sans erreur quand rien n’est rendu', async () => {
    stubFoundry();
    const action = fakeAction();
    const { button, actor } = await actionButton(action);

    await expect(button._onLeftClick()).resolves.toBeUndefined();

    expect(action.use).toHaveBeenCalledWith({ actor });
  });

  it('retire l’infobulle au clic', async () => {
    const tooltip = { _destroy: vi.fn() };
    const deactivate = stubFoundry({ _tooltip: tooltip });
    const { button } = await actionButton();

    await button._onLeftClick();

    expect(tooltip._destroy).toHaveBeenCalledWith(true);
    expect(deactivate).toHaveBeenCalled();
  });

  it('n’affiche pas une infobulle encore en préparation au moment du clic', async () => {
    stubFoundry();
    const { button } = await actionButton();
    const rendered = vi.fn();
    let prepared!: (data: object) => void;
    button.getTooltipData = () => new Promise((resolve) => (prepared = resolve));
    Object.defineProperty(button, 'tooltipCls', {
      value: class {
        render = rendered;
        _destroy() {}
      },
    });

    const hover = button._onTooltipMouseEnter();
    await button._onLeftClick();
    prepared({ title: 'x' });
    await hover;

    expect(rendered).not.toHaveBeenCalled();
  });

  it('n’affiche pas une infobulle encore en préparation quand la souris est partie', async () => {
    stubFoundry();
    const { button } = await actionButton();
    const rendered = vi.fn();
    let prepared!: (data: object) => void;
    button.getTooltipData = () => new Promise((resolve) => (prepared = resolve));
    Object.defineProperty(button, 'tooltipCls', {
      value: class {
        render = rendered;
        _destroy() {}
      },
    });

    const hover = button._onTooltipMouseEnter();
    await button._onMouseLeave();
    prepared({ title: 'x' });
    await hover;

    expect(rendered).not.toHaveBeenCalled();
  });
});
