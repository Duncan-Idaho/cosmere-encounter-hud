import type { ArgonItemButton, ArgonTooltip } from '../types/argon';
import { MODULE_ID } from '../constants';
import { argonHud } from './hud';

export const TOOLTIPS_HIDDEN_SETTING = 'tooltipsHidden';

/** Réglage du client : les infobulles d'Argon sont cachées. */
export const tooltipsHidden = (): boolean =>
  game.settings!.get(MODULE_ID, TOOLTIPS_HIDDEN_SETTING) === true;

/** Petit bouton en haut à droite de l'infobulle : la cache jusqu'à ce qu'on la réaffiche. */
export function addHideButton(root: HTMLElement, onHide: () => void): void {
  const label = game.i18n!.localize(`${MODULE_ID}.tooltip.hide`);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ceh-tooltip-hide';
  button.title = label;
  button.ariaLabel = label;
  button.innerHTML = '<i class="fa-solid fa-eye-slash" inert></i>';
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onHide();
  });
  (root.querySelector('.ech-tooltip-header') ?? root).append(button);
}

interface Guarded extends ArgonItemButton {
  /** Compte les clics et départs de souris : une infobulle préparée avant ne s'affiche plus. */
  _dismissals?: number;
}

/** Retire l'infobulle d'un bouton, affichée ou encore en préparation. */
export function dismissTooltip(button: ArgonItemButton): void {
  const guarded = button as Guarded;
  guarded._dismissals = (guarded._dismissals ?? 0) + 1;
  guarded._tooltip?._destroy(true);
  argonHud()?._tooltip?._destroy(true);
  guarded._tooltip = null;
  game.tooltip!.deactivate();
}

/**
 * L'infobulle d'Argon s'afficherait même après un clic ou un départ survenu pendant sa préparation,
 * et rien ne la retirerait plus. Posé sur le prototype : une classe intermédiaire ferait chercher à
 * Argon un gabarit à son nom.
 */
export function guardTooltip(Button: { prototype: unknown }): void {
  const prototype = Button.prototype as Guarded;
  const leave = prototype._onMouseLeave;

  prototype._onTooltipMouseEnter = async function (this: Guarded) {
    if (tooltipsHidden()) return;
    const seen = this._dismissals ?? 0;
    const data = await this.getTooltipData();
    if (!data || seen !== (this._dismissals ?? 0)) return;
    const tooltip: ArgonTooltip = new this.tooltipCls(data, this.element, this.tooltipOrientation);
    this._tooltip = tooltip;
    await tooltip.render();
    const root = (tooltip as unknown as { element: HTMLElement }).element;
    addHideButton(root, () => {
      void game.settings!.set(MODULE_ID, TOOLTIPS_HIDDEN_SETTING, true);
      dismissTooltip(this);
    });
    if (seen !== (this._dismissals ?? 0)) dismissTooltip(this);
  };

  prototype._onMouseLeave = async function (this: Guarded, event?: MouseEvent) {
    this._dismissals = (this._dismissals ?? 0) + 1;
    await leave.call(this, event);
  };
}
