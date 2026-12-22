import { MODULE_ID } from '../constants';
import {
  actorCombatants,
  type NoFastTurnStatus,
  speedButtonState,
  turnButtonState,
  turnEntry,
} from '../combat/turn';
import type { ArgonActionPanel, ArgonComponent, ArgonCoreHud } from '../types/argon';
import type { CosmereCombat, CosmereCombatant } from '../types/cosmere';
import { turnRights } from '../settings';
import { refreshActionGray } from './action-gray';
import type { CostPanel } from './action-panels';
import { scheduleBarFit } from './bar';

const key = (name: string) => `${MODULE_ID}.turn.${name}`;

type Speed = CosmereCombatant['turnSpeed'];

const speedIcon = (speed: Speed | undefined) =>
  speed === 'fast' ? 'icons/svg/clockwork.svg' : 'icons/svg/wing.svg';

const SUFFIX: Record<Speed, string> = { fast: 'Fast', slow: 'Slow' };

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
 * L'entrée d'un bouton de tour : sans vitesse, le bouton ordinaire (aucun pour un boss) ; avec, l'entrée
 * du boss à cette vitesse, qui a son propre bouton.
 */
function buttonTurn(component: ArgonComponent, speed: Speed | null): Turn | null {
  const turn = currentTurn(component);
  if (!speed) return turn?.combatant.isBoss ? null : turn;
  if (!turn) return null;
  const { combat } = turn;
  const combatant = actorCombatants(combat, component.actor!, component.token?.id).find(
    (c) => c.isBoss && c.turnSpeed === speed,
  );
  return combatant ? { combat, combatant } : null;
}

/**
 * Le panneau de tour : commencer, finir, changer de vitesse. Sans bouton à montrer, Argon le masque ;
 * les actions restantes sont dans la colonne de gauche (`movement-hud.ts`). Le joueur a
 * les droits nécessaires sur ses combattants et sur `turn` : aucune requête au MJ. La remise à zéro
 * des actions au début du tour est faite par Advanced Encounters chez le MJ actif.
 */
export function defineTurnPanel(coreHud: ArgonCoreHud) {
  const { ActionPanel } = coreHud.ARGON.MAIN;
  const { ActionButton } = coreHud.ARGON.MAIN.BUTTONS;

  /**
   * L'aspect grisé et l'infobulle suivent l'état. Pas de classe intermédiaire : Argon déduit le gabarit
   * du nom de la classe parente.
   */
  function decorate(button: ArgonComponent, grayed: boolean, tooltip: string) {
    button.element.classList.toggle('ceh-grayed', grayed);
    if (tooltip) button.element.dataset.tooltip = tooltip;
    else delete button.element.dataset.tooltip;
  }

  /** Pourquoi le tour rapide est interdit : le nom de l'état. */
  function barredTooltip(status: NoFastTurnStatus | undefined): string {
    if (!status) return '';
    const i18n = game.i18n!;
    return i18n.format(key('barred'), { state: i18n.localize(key(`state.${status}`)) });
  }

  /** Clic forcé malgré l'interdit (réglage permissif) : l'avertissement d'Advanced Encounters. */
  function warnBarred(status: NoFastTurnStatus | undefined) {
    if (!status || turnRights().usability !== 'warn') return;
    (ui as unknown as { notifications: { warn(message: string): void } }).notifications.warn(
      barredTooltip(status),
    );
  }

  /**
   * Commencer, puis finir, puis « tour terminé » (grisé). Un bouton pour un acteur ordinaire ; un boss
   * en a deux, un par entrée.
   */
  class CosmereTurnButton extends ActionButton {
    private busy = false;

    constructor(private readonly speed: Speed | null = null) {
      super();
    }

    private get state() {
      const turn = buttonTurn(this, this.speed);
      return turn
        ? { turn, state: turnButtonState(turn.combat, turn.combatant, turnRights()) }
        : null;
    }

    get label() {
      const phase = this.state?.state.phase ?? 'start';
      return key(this.speed ? `${phase}${SUFFIX[this.speed]}` : phase);
    }

    get icon() {
      if (this.speed) return speedIcon(this.speed);
      return this.state?.state.phase === 'start'
        ? 'icons/svg/combat.svg'
        : 'modules/enhancedcombathud/icons/duration.webp';
    }

    get colorScheme() {
      return this.state?.state.phase === 'end' ? 4 : 0;
    }

    get visible() {
      return !!this.state;
    }

    async _renderInner() {
      await super._renderInner();
      decorate(this, this.grayed, barredTooltip(this.state?.state.barredBy));
    }

    get grayed() {
      return this.state?.state.grayed ?? true;
    }

    async _onLeftClick() {
      const current = this.state;
      if (this.busy || !current?.state.usable) return;
      warnBarred(current.state.barredBy);
      const { combat, combatant } = current.turn;
      this.busy = true;
      try {
        if (current.state.phase === 'end') await combat.nextTurn();
        else {
          // Début, ou reprise forcée d'un tour joué ; comme le suivi d'Advanced Encounters.
          await combatant.markActivated();
          await combat.setCurrentTurnFromCombatant(combatant);
        }
      } finally {
        this.busy = false;
      }
    }
  }

  /** Le mode actuel ; un clic bascule, sauf si la phase visée est close. */
  class CosmereTurnSpeedButton extends ActionButton {
    private get state() {
      const turn = currentTurn(this);
      return turn
        ? { turn, state: speedButtonState(turn.combat, turn.combatant, turnRights()) }
        : null;
    }

    get label() {
      return key(currentTurn(this)?.combatant.turnSpeed === 'fast' ? 'fast' : 'slow');
    }

    get icon() {
      return speedIcon(currentTurn(this)?.combatant.turnSpeed);
    }

    get visible() {
      return !!this.state?.state;
    }

    async _renderInner() {
      await super._renderInner();
      decorate(this, this.grayed, this.tooltip);
    }

    get grayed() {
      return this.state?.state?.grayed ?? true;
    }

    get tooltip() {
      const fast = currentTurn(this)?.combatant.turnSpeed === 'fast';
      return (
        barredTooltip(this.state?.state?.barredBy) ||
        game.i18n!.localize(key(fast ? 'toSlow' : 'toFast'))
      );
    }

    async _onLeftClick() {
      const current = this.state;
      if (!current?.state?.usable) return;
      warnBarred(current.state.barredBy);
      await current.turn.combatant.toggleTurnSpeed();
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
        new CosmereTurnButton(),
        new CosmereTurnSpeedButton(),
        new CosmereTurnButton('fast'),
        new CosmereTurnButton('slow'),
      ];
    }

    /**
     * Les boutons en une colonne : la vitesse en haut, le tour en bas ; pour un boss, le tour rapide
     * en haut et le lent en bas.
     */
    async _renderInner() {
      await super._renderInner();
      const [turn, speed, fast, slow] = this.buttons;
      const column = document.createElement('div');
      column.className = 'cosmere-column action-element-container';
      column.append(speed!.element, turn!.element, fast!.element, slow!.element);
      this.element.append(column);
    }

    async refresh() {
      await Promise.all(this.buttons.map((button) => button.render()));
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
    const argon = (
      ui as unknown as {
        ARGON?: {
          _actor?: object | null;
          itemButtons?: unknown[];
          components?: { main?: ArgonActionPanel[] };
        };
      }
    ).ARGON;
    refreshActionGray(argon?.itemButtons ?? []);
    for (const panel of argon?.components?.main ?? []) {
      if (panel instanceof panelClass) void (panel as InstanceType<TurnPanelClass>).refresh();
      // HUD fermé : Argon garde ses composants, sans acteur.
      else if (argon?._actor) void (panel as Partial<CostPanel>).refreshStandUp?.();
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
  // Les états sont des effets de l'acteur : le tour rapide et les actions interdits, et « Se relever », les suivent.
  Hooks.on('createActiveEffect', schedule);
  Hooks.on('updateActiveEffect', schedule);
  Hooks.on('deleteActiveEffect', schedule);
}
