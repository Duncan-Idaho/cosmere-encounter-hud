import type { ArgonItemButton, ArgonTooltip } from '../types/argon';
import { argonHud } from './hud';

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
    const seen = this._dismissals ?? 0;
    const data = await this.getTooltipData();
    if (!data || seen !== (this._dismissals ?? 0)) return;
    const tooltip: ArgonTooltip = new this.tooltipCls(data, this.element, this.tooltipOrientation);
    this._tooltip = tooltip;
    await tooltip.render();
    if (seen !== (this._dismissals ?? 0)) dismissTooltip(this);
  };

  prototype._onMouseLeave = async function (this: Guarded, event?: MouseEvent) {
    this._dismissals = (this._dismissals ?? 0) + 1;
    await leave.call(this, event);
  };
}
