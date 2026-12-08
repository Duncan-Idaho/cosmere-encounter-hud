import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineActionPanels } from '../src/argon/action-panels';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { fakeAction } from './fake-cosmere';

interface Component {
  label: string;
  icon: string;
  colorScheme: number;
  quantity: number | null;
  item: unknown;
  _getButtons(): Promise<Component[]>;
  _getPanel(): Promise<{ options: { id: string; buttons: Component[] } }>;
  _onLeftClick(): Promise<void>;
  _onMouseLeave(): Promise<void>;
  _onTooltipMouseEnter(): Promise<void>;
  getTooltipData(): Promise<unknown>;
}

afterEach(() => vi.unstubAllGlobals());

function panels(actions = [fakeAction()]) {
  const classes = defineActionPanels(asCoreHud(fakeCoreHud()).ARGON);
  const actor = { actions };
  return classes.slice(0, 6).map((Panel) => {
    const panel = new Panel() as unknown as Component;
    Object.defineProperty(panel, 'actor', { value: actor });
    return panel;
  });
}

async function actionButton(action = fakeAction()) {
  const [panel] = panels([action]);
  const [costButton] = await panel!._getButtons();
  const { options } = await costButton!._getPanel();
  const button = options.buttons[0]!;
  const actor = { name: 'Acteur' };
  Object.defineProperty(button, 'actor', { value: actor });
  return { button, actor };
}

function stubFoundry(argon: object = {}) {
  const deactivate = vi.fn();
  vi.stubGlobal('ui', { ARGON: argon });
  vi.stubGlobal('game', { tooltip: { deactivate } });
  return deactivate;
}

describe('panneaux d’actions', () => {
  it('masque un panneau vide et ouvre les actions du coût', async () => {
    const reaction = fakeAction({ name: 'Esquiver', cost: { type: 'rea', value: null } });

    const buttons = await Promise.all(panels([reaction]).map((panel) => panel._getButtons()));

    expect(buttons.map((b) => b.length)).toEqual([0, 0, 0, 0, 1, 0]);
    const button = buttons[4]![0]!;
    expect(button.label).toBe('COSMERE.Actor.ActionCosts.Reaction');
    expect(button.icon).toBe('modules/cosmere-encounter-hud/assets/icons/reaction.svg');
    expect(button.colorScheme).toBe(3);
    const { options } = await button._getPanel();
    expect(options.id).toBe('cosmere-actions-reaction');
    expect(options.buttons.map((b) => b.item)).toEqual([reaction]);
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
