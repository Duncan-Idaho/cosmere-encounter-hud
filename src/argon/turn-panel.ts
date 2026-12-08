import { MODULE_ID } from '../constants';
import {
  actorCombatants,
  canEndTurn,
  canStartTurn,
  canToggleSpeed,
  pipRows,
  turnEntry,
} from '../combat/turn';
import type { ArgonActionPanel, ArgonComponent, ArgonCoreHud } from '../types/argon';
import type { CosmereCombat, CosmereCombatant } from '../types/cosmere';
import { scheduleBarFit } from './bar';
import { renderPips } from './pips';

const key = (name: string) => `${MODULE_ID}.turn.${name}`;

/** Un boss a un tour rapide et un tour lent : les boutons disent lequel. */
function turnKey(name: 'start' | 'end', combatant: CosmereCombatant | undefined): string {
  if (!combatant?.isBoss) return key(name);
  return key(`${name}${combatant.turnSpeed === 'fast' ? 'Fast' : 'Slow'}`);
}

interface Turn {
  combat: CosmereCombat;
  combatant: CosmereCombatant;
}

/** Le combat affiché et l'entrée de l'acteur du composant ; `null` s'il n'y est pas. */
export function currentTurn({ actor, token }: ArgonComponent): Turn | null {
  const combat = game.combat as unknown as CosmereCombat | null | undefined;
  if (!combat || !actor) return null;
  const combatant = turnEntry(combat, actorCombatants(combat, actor, token?.id));
  return combatant ? { combat, combatant } : null;
}

/**
 * Le panneau de tour : commencer, finir, changer de vitesse, et les pastilles restantes. Le joueur a
 * les droits nécessaires sur ses combattants et sur `turn` : aucune requête au MJ. La remise à zéro
 * des actions au début du tour est faite par Advanced Encounters chez le MJ actif.
 */
export function defineTurnPanel(coreHud: ArgonCoreHud) {
  const { ActionPanel } = coreHud.ARGON.MAIN;
  const { ActionButton } = coreHud.ARGON.MAIN.BUTTONS;

  class CosmereStartTurnButton extends ActionButton {
    private busy = false;

    get label() {
      return turnKey('start', currentTurn(this)?.combatant);
    }

    get icon() {
      return 'icons/svg/combat.svg';
    }

    get visible() {
      const turn = currentTurn(this);
      return !!turn && canStartTurn(turn.combat, turn.combatant);
    }

    async _onLeftClick() {
      const turn = currentTurn(this);
      if (this.busy || !turn || !canStartTurn(turn.combat, turn.combatant)) return;
      this.busy = true;
      try {
        // Comme le suivi d'Advanced Encounters.
        await turn.combatant.markActivated();
        await turn.combat.setCurrentTurnFromCombatant(turn.combatant);
      } finally {
        this.busy = false;
      }
    }
  }

  class CosmereEndTurnButton extends ActionButton {
    get label() {
      return turnKey('end', currentTurn(this)?.combatant);
    }

    get icon() {
      return 'modules/enhancedcombathud/icons/duration.webp';
    }

    get colorScheme() {
      return 4;
    }

    get visible() {
      const turn = currentTurn(this);
      return !!turn && canEndTurn(turn.combat, turn.combatant);
    }

    async _onLeftClick() {
      const turn = currentTurn(this);
      if (turn && canEndTurn(turn.combat, turn.combatant)) await turn.combat.nextTurn();
    }
  }

  class CosmereTurnSpeedButton extends ActionButton {
    /** La vitesse qu'un clic donnera. */
    get label() {
      return key(currentTurn(this)?.combatant.turnSpeed === 'fast' ? 'toSlow' : 'toFast');
    }

    get icon() {
      const fast = currentTurn(this)?.combatant.turnSpeed === 'fast';
      return fast ? 'icons/svg/clockwork.svg' : 'icons/svg/wing.svg';
    }

    get visible() {
      const turn = currentTurn(this);
      return !!turn && canToggleSpeed(turn.combatant);
    }

    async _onLeftClick() {
      const turn = currentTurn(this);
      if (turn && canToggleSpeed(turn.combatant)) await turn.combatant.toggleTurnSpeed();
    }
  }

  class CosmereTurnPanel extends ActionPanel {
    get label() {
      return `${MODULE_ID}.panel.turn`;
    }

    get classes() {
      return ['actions-container', 'cosmere-turn-panel'];
    }

    async _getButtons() {
      return [
        new CosmereStartTurnButton(),
        new CosmereEndTurnButton(),
        new CosmereTurnSpeedButton(),
      ];
    }

    /** Les boutons en une colonne : la vitesse en haut, commencer ou finir en bas. */
    async _renderInner() {
      await super._renderInner();
      const [start, end, speed] = this.buttons;
      const column = document.createElement('div');
      column.className = 'cosmere-column action-element-container';
      column.append(speed!.element, start!.element, end!.element);
      this.element.append(column);
    }

    /** Argon y dessine une seule rangée de pastilles ; ici une par groupe. */
    updateActionUse() {
      const combatant = currentTurn(this)?.combatant;
      renderPips(
        this.element,
        combatant ? { speed: combatant.turnSpeed, rows: pipRows(combatant) } : null,
      );
    }

    /** Visible tant que l'acteur est au combat, même sans bouton : les pastilles restent. */
    updateVisibility() {
      this.element.classList.toggle('hidden', !currentTurn(this));
    }

    async refresh() {
      await Promise.all(this.buttons.map((button) => button.render()));
      this.updateActionUse();
      this.updateVisibility();
      scheduleBarFit();
    }
  }

  return CosmereTurnPanel;
}

type TurnPanelClass = ReturnType<typeof defineTurnPanel>;

/**
 * Argon ne suit ni les combattants ni le tour (F5). Les changements arrivent en rafale (activation,
 * tour, remise à zéro des actions) : un seul redessin, différé.
 */
export function watchTurn(panelClass: TurnPanelClass): void {
  let pending = false;
  const redraw = () => {
    pending = false;
    const argon = (ui as unknown as { ARGON?: { components?: { main?: ArgonActionPanel[] } } })
      .ARGON;
    for (const panel of argon?.components?.main ?? []) {
      if (panel instanceof panelClass) void (panel as InstanceType<TurnPanelClass>).refresh();
    }
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    setTimeout(redraw, 50);
  };
  Hooks.on('createCombat', schedule);
  Hooks.on('updateCombat', schedule);
  Hooks.on('deleteCombat', schedule);
  Hooks.on('createCombatant', schedule);
  Hooks.on('updateCombatant', schedule);
  Hooks.on('deleteCombatant', schedule);
}
