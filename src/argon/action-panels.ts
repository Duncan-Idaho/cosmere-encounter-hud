import { ACTION_COSTS, COST_LABELS, groupActionsByCost, type ActionCost } from '../actions/cost';
import { actionTooltipData, type TooltipContext } from '../actions/tooltip';
import type { ArgonClasses, ArgonComponentClass, ArgonTooltip } from '../types/argon';
import type { CosmereAction, CosmereActionActor } from '../types/cosmere';
import { argonHud } from './hud';
import { icon } from './icon';
import { definePackPanel } from './pack-panel';

/** Teinte d'Argon : 2 action gratuite, 3 réaction, 0 style normal. */
const COLOR_SCHEMES: Partial<Record<ActionCost, number>> = { free: 2, reaction: 3 };

/**
 * Un panneau par coût, qui ouvre la liste de ses actions (une barre de boutons directs déborderait
 * avec les seules actions de base) ; puis le pack d'actions et les macros d'Argon.
 */
export function defineActionPanels({ MAIN, PREFAB }: ArgonClasses): ArgonComponentClass[] {
  const { ActionPanel, BUTTONS, BUTTON_PANELS } = MAIN;

  class CosmereActionButton extends BUTTONS.ItemButton {
    /** Change au clic et au départ de la souris : une infobulle préparée avant ne s'affiche plus. */
    _dismissals = 0;

    get hasTooltip() {
      return true;
    }

    get quantity() {
      return this.item.system.resources?.uses?.value ?? null;
    }

    async getTooltipData() {
      return actionTooltipData(this.item, {
        localize: (key) => game.i18n!.localize(key),
        escape: (text) => foundry.utils.escapeHTML(text),
        enrich: (html) =>
          foundry.applications.ux.TextEditor.implementation.enrichHTML(html, {
            relativeTo: this.item as unknown as Item,
            rollData: (this.actor as unknown as CosmereActionActor).getRollData(),
          }),
        config: (CONFIG as unknown as { COSMERE: TooltipContext['config'] }).COSMERE,
      });
    }

    // Celle d'Argon afficherait l'infobulle même après un clic ou un départ survenu pendant sa
    // préparation, et rien ne la retirerait plus.
    async _onTooltipMouseEnter() {
      const seen = this._dismissals;
      const data = await this.getTooltipData();
      if (!data || seen !== this._dismissals) return;
      const tooltip: ArgonTooltip = new this.tooltipCls(
        data,
        this.element,
        this.tooltipOrientation,
      );
      this._tooltip = tooltip;
      await tooltip.render();
      if (seen !== this._dismissals) this._dismissTooltip();
    }

    async _onMouseLeave(event?: MouseEvent) {
      this._dismissals += 1;
      await super._onMouseLeave(event);
    }

    _dismissTooltip() {
      this._tooltip?._destroy(true);
      argonHud()?._tooltip?._destroy(true);
      this._tooltip = null;
      game.tooltip!.deactivate();
    }

    async _onLeftClick() {
      this._dismissals += 1;
      this._dismissTooltip();
      // `null` en retour n'est pas une erreur : action sans jet, abandonnée ou bloquée par Advanced
      // Encounters, qui avertit lui-même.
      await this.item.use({ actor: this.actor as unknown as CosmereActionActor });
    }
  }

  function costPanel(cost: ActionCost) {
    const label = COST_LABELS[cost];

    class CosmereCostButton extends BUTTONS.ButtonPanelButton {
      actions: CosmereAction[] = [];

      get label() {
        return label;
      }

      get icon() {
        return icon(cost);
      }

      get colorScheme() {
        return COLOR_SCHEMES[cost] ?? 0;
      }

      async _getPanel() {
        return new BUTTON_PANELS.ButtonPanel({
          id: `cosmere-actions-${cost}`,
          buttons: this.actions.map((item) => new CosmereActionButton({ item })),
        });
      }
    }

    class CosmereActionPanel extends ActionPanel {
      get label() {
        return label;
      }

      // Appelé deux fois par rendu ; sans bouton, Argon n'affiche pas le panneau.
      async _getButtons() {
        const actions = groupActionsByCost((this.actor as unknown as CosmereActionActor).actions)[
          cost
        ];
        if (!actions.length) return [];
        const button = new CosmereCostButton();
        button.actions = actions;
        return [button];
      }
    }
    // Un nom par panneau, pour les hooks de rendu d'Argon ; le gabarit vient de la parente.
    const suffix = cost.charAt(0).toUpperCase() + cost.slice(1);
    Object.defineProperty(CosmereActionPanel, 'name', { value: `CosmereActionPanel${suffix}` });
    return CosmereActionPanel;
  }

  return [...ACTION_COSTS.map(costPanel), definePackPanel(MAIN), PREFAB.MacroPanel];
}
