import {
  ACTION_COSTS,
  actionCost,
  COST_GLYPHS,
  COST_LABELS,
  groupActionsByCost,
  type ActionCost,
} from '../actions/cost';
import { resolveDamage, type FormulaActor } from '../actions/formula';
import { actionTooltipData, type TooltipContext } from '../actions/tooltip';
import { panelPlan } from '../layout/bar';
import type { ArgonClasses, ArgonComponent, ArgonComponentClass } from '../types/argon';
import type { CosmereAction, CosmereActionActor, HeldItem } from '../types/cosmere';
import type { StrikeMode } from '../weapons/reaction';
import { isAdversaryAttack } from '../weapons/reactive';
import { scheduleBarFit } from './bar';
import { canStandUp, hasStandUpAction, standUp, standUpAvailable } from '../conditions/encounters';
import { MODULE_ID } from '../constants';
import { actionGray } from './action-gray';
import {
  applyReaction,
  reachText,
  reactionDetails,
  reactionMode,
  reactionOf,
} from './reaction-mode';
import { strikeFromAction, strikeWith } from './strike-flow';
import { icon } from './icon';
import { dismissTooltip, guardTooltip } from './tooltip-guard';
import { hiddenActionIds, hideAction } from './hidden-actions';
import { visibleActions } from '../actions/hidden';
import { currentTurn } from './turn-panel';

/** Teinte d'Argon : 2 action gratuite, 3 réaction, 0 style normal. */
const COLOR_SCHEMES: Partial<Record<ActionCost, number>> = { free: 2, reaction: 3 };

function defineActionButton({ MAIN }: ArgonClasses) {
  class CosmereActionButton extends MAIN.BUTTONS.ItemButton {
    get hasTooltip() {
      return true;
    }

    get colorScheme() {
      const { type } = this.item.system.activation?.cost ?? {};
      return COLOR_SCHEMES[type === 'fre' ? 'free' : type === 'rea' ? 'reaction' : 'act1'] ?? 0;
    }

    get quantity() {
      return this.item.system.resources?.uses?.value ?? null;
    }

    async getTooltipData() {
      const mode = this.mode;
      const data = await actionTooltipData(this.item, {
        localize: (key) => game.i18n!.localize(key),
        escape: (text) => foundry.utils.escapeHTML(text),
        resolveDamage: (damage) =>
          resolveDamage(damage, this.actor as unknown as FormulaActor, (formula, data, options) =>
            Roll.replaceFormulaData(formula, data, options),
          ),
        enrich: (html) =>
          foundry.applications.ux.TextEditor.implementation.enrichHTML(html, {
            relativeTo: this.item as unknown as Item,
            rollData: (this.actor as unknown as CosmereActionActor).getRollData(),
          }),
        config: (CONFIG as unknown as { COSMERE: TooltipContext['config'] }).COSMERE,
      });
      const reach = mode === 'normal' ? '' : reachText(this.attack);
      if (reach) data.details?.unshift({ label: `${MODULE_ID}.tooltip.reach`, value: reach });
      data.details?.unshift(...reactionDetails(this, mode));
      return data;
    }

    private get attack() {
      return this.item as unknown as HeldItem;
    }

    /** L'attaque d'un adversaire est une action : comme une arme, elle vaut une réaction hors de son tour. */
    get mode(): StrikeMode {
      return this.actor && isAdversaryAttack(this.attack, this.actor)
        ? reactionMode(this, this.attack)
        : 'normal';
    }

    get gray() {
      if (this.mode !== 'normal') return { grayed: false, usable: true };
      const cost = actionCost(this.item as unknown as CosmereAction) ?? 'special';
      return actionGray(this, cost, this.item);
    }

    applyGrayed() {
      if (!this.element) return;
      this.element.classList.toggle('ceh-grayed', this.gray.grayed);
      applyReaction(this, this.mode);
    }

    async _renderInner() {
      await super._renderInner();
      this.applyGrayed();
    }

    async _onLeftClick() {
      if (!this.gray.usable) return;
      dismissTooltip(this);
      const mode = this.mode;
      if (mode !== 'normal') {
        await strikeWith(this.attack, mode === 'reaction' ? reactionOf(this) : null);
        return;
      }
      const actor = this.actor as unknown as CosmereActionActor;
      // *Strike* et *Reactive Strike* n'attaquent pas : le HUD demande l'arme et lance sa frappe.
      if (await strikeFromAction(this.item, actor)) return;
      // `null` en retour n'est pas une erreur : action sans jet, abandonnée ou bloquée par Advanced
      // Encounters, qui avertit lui-même.
      await this.item.use({ actor });
    }
  }

  guardTooltip(CosmereActionButton, (button) =>
    hideAction((button as unknown as { actor: CosmereActionActor }).actor, button.item),
  );
  return CosmereActionButton;
}

/**
 * « Se relever », en tête des actions gratuites : comme l'icône du suivi d'Advanced Encounters, permis à tout moment du
 * combat. Visible seulement quand il sert, et que l'acteur n'a pas l'action équivalente d'Advanced Cards.
 */
function defineStandUpButton({ MAIN }: ArgonClasses) {
  class CosmereStandUpButton extends MAIN.BUTTONS.ActionButton {
    get label() {
      return `${MODULE_ID}.actions.standUp`;
    }

    get icon() {
      return icon('stand-up');
    }

    get colorScheme() {
      return COLOR_SCHEMES.free!;
    }

    get visible() {
      const turn = currentTurn(this);
      if (!turn || hasStandUpAction(this.actor as unknown as CosmereActionActor)) return false;
      return canStandUp(turn.combatant);
    }

    async _onLeftClick() {
      const turn = currentTurn(this);
      if (turn && this.visible) await standUp(turn.combatant);
    }
  }

  return CosmereStandUpButton;
}

/** Le bouton +N : il ouvre, dans le tiroir d'Argon, les actions qui ne tiennent pas dans la barre. */
export function defineMoreButton(argon: ArgonClasses, ActionButton = defineActionButton(argon)) {
  const { BUTTONS, BUTTON_PANELS } = argon.MAIN;

  class CosmereMoreButton extends BUTTONS.ButtonPanelButton {
    cost: ActionCost = 'act1';
    actions: CosmereAction[] = [];

    get classes() {
      return ['action-element', 'ech-blur', 'cosmere-more'];
    }

    get label() {
      return `+${this.actions.length}`;
    }

    get icon() {
      return '';
    }

    get colorScheme() {
      return COLOR_SCHEMES[this.cost] ?? 0;
    }

    async _getPanel() {
      return new BUTTON_PANELS.ButtonPanel({
        id: `cosmere-actions-${this.cost}`,
        buttons: this.actions.map((item) => new ActionButton({ item })),
      });
    }
  }

  return { MoreButton: CosmereMoreButton, ActionButton };
}

export interface CostPanel extends ArgonComponent {
  readonly cosmereCost: ActionCost;
  /** Nombre de boutons visibles du panneau. */
  readonly actionCount: number;
  /** Range les boutons dans `columns` colonnes, le surplus derrière +N. */
  arrange(columns: number): Promise<void>;
  /** Montre ou retire « Se relever » quand l'état a changé. */
  refreshStandUp(): Promise<void>;
}

/**
 * Un panneau par coût, titré de son glyphe : les actions en boutons directs, en boutons carrés, deux petits par
 * colonne (un grand par colonne pour les actions à 3 actions) ; la place de chaque panneau vient de `bar.ts`.
 */
export function defineActionPanels(argon: ArgonClasses): ArgonComponentClass[] {
  const { ActionPanel } = argon.MAIN;
  const { MoreButton, ActionButton } = defineMoreButton(argon);
  const StandUpButton = defineStandUpButton(argon);

  function costPanel(cost: ActionCost) {
    // La dernière largeur calculée : un redessin ne passe pas par la barre entière.
    let last = Infinity;

    class CosmereActionPanel extends ActionPanel {
      private arranged: number | null = null;
      private more: (InstanceType<typeof MoreButton> & { panel?: ArgonComponent }) | null = null;

      private standUpShown = false;

      private get standUp() {
        return this.buttons.find((button) => button instanceof StandUpButton);
      }

      private get visibleButtons() {
        return this.buttons.filter((button) => button !== this.standUp || this.standUpShown);
      }

      get cosmereCost() {
        return cost;
      }

      get actionCount() {
        return this.visibleButtons.length;
      }

      get label() {
        return COST_LABELS[cost];
      }

      get classes() {
        return ['actions-container', 'cosmere-cost-panel', `cosmere-cost-${cost}`];
      }

      // Appelé deux fois par rendu ; sans bouton, Argon n'affiche pas le panneau.
      async _getButtons() {
        const actor = this.actor as unknown as CosmereActionActor;
        const visible = visibleActions(actor.actions, hiddenActionIds(actor));
        const actions = groupActionsByCost(visible)[cost];
        const buttons = actions.map((item) => new ActionButton({ item, inActionPanel: true }));
        // Toujours là, même caché : Argon n'affiche pas un panneau sans bouton, et l'état arrive plus tard.
        return cost === 'free' && standUpAvailable() ? [new StandUpButton(), ...buttons] : buttons;
      }

      async _renderInner() {
        await super._renderInner();
        // Le titre est le glyphe du coût, écrit par `hud.css` dans la police du système.
        this.element.dataset.glyph = COST_GLYPHS[cost];
        this.arranged = null;
        this.more = null;
        this.standUpShown = !!this.standUp?.visible;
        // Comme au dernier calcul ; la barre ajuste ensuite.
        await this.arrange(last);
        scheduleBarFit();
      }

      async arrange(columns: number) {
        last = columns;
        const buttons = this.visibleButtons;
        if (!buttons.length) return;
        const plan = panelPlan(cost, buttons.length, columns);
        if (plan.columns === this.arranged) return;
        this.arranged = plan.columns;

        this.more?.panel?.element.remove();
        this.more = null;
        for (const column of this.element.querySelectorAll(':scope > .cosmere-column')) {
          column.remove();
        }
        for (const button of this.buttons) button.element.remove();

        const slots = buttons.slice(0, plan.shown).map((button) => button.element);
        if (plan.hidden) {
          const more = new MoreButton();
          more.cost = cost;
          // « Se relever » est en tête, donc toujours en bouton direct.
          more.actions = buttons
            .slice(plan.shown)
            .map((button) => (button as InstanceType<typeof ActionButton>).item);
          Object.assign(more, { _parent: this });
          this.more = more;
          slots.push(more.element);
        }

        for (let index = 0; index < slots.length; index += plan.perColumn) {
          const column = document.createElement('div');
          column.className = `cosmere-column cosmere-square cosmere-${plan.size}`;
          column.append(...slots.slice(index, index + plan.perColumn));
          this.element.append(column);
        }
        const more = this.more as typeof this.more;
        await more?.render();
        // Un autre rangement a pu passer pendant le rendu : son tiroir ne doit pas rester.
        if (more !== this.more) more?.panel?.element.remove();
      }

      async refreshStandUp() {
        const button = this.standUp;
        if (!button || button.visible === this.standUpShown) return;
        this.standUpShown = button.visible;
        button.element.classList.toggle('hidden', !button.visible);
        this.updateVisibility();
        this.arranged = null;
        await this.arrange(last);
        scheduleBarFit();
      }
    }
    // Un nom par panneau, pour les hooks de rendu d'Argon ; le gabarit vient de la parente.
    const suffix = cost.charAt(0).toUpperCase() + cost.slice(1);
    Object.defineProperty(CosmereActionPanel, 'name', { value: `CosmereActionPanel${suffix}` });
    return CosmereActionPanel;
  }

  return ACTION_COSTS.map(costPanel);
}
