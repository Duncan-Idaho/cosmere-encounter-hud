import { ACTOR_TYPES, MODULE_ID, SYSTEM_ID } from '../constants';
import { formatPortrait, type Translator } from '../portrait/format';
import { canRest, restButtons, type CombatLike } from '../portrait/rest';
import type { ArgonCoreHud } from '../types/argon';
import { createDrawerPanel } from './drawer';
import { defineMovementPanel, watchMovement } from './movement-hud';
import { defineTurnPanel, watchTurn } from './turn-panel';
import type { CosmereActor, CosmereInjuryTypes } from '../types/cosmere';

const translator: Translator = {
  localize: (key) => game.i18n!.localize(key),
  format: (key, data) => game.i18n!.format(key, data as Record<string, string>),
};

const cosmere = (actor: Actor) => actor as unknown as CosmereActor;

/**
 * Déclare à Argon les composants du système. Les classes sont définies ici : leurs parentes
 * n'existent qu'à `argonInit`. Chacune hérite directement d'une classe d'Argon, qui en déduit le
 * gabarit et les noms de hooks.
 */
export function registerArgon(coreHud: ArgonCoreHud, systemId: string): void {
  if (systemId !== SYSTEM_ID) return;
  const { PORTRAIT, DRAWER, MAIN, WeaponSets, ButtonHud } = coreHud.ARGON;

  class CosmereEffect extends PORTRAIT.Effect {
    // La classe d'Argon journalise une erreur au clic ; le clic droit, qui retire l'effet, reste le sien.
    async _onLeftClick() {}
  }

  class CosmerePortraitPanel extends PORTRAIT.PortraitPanel {
    get template() {
      return `modules/${MODULE_ID}/templates/portrait.hbs`;
    }

    get effectClass() {
      return CosmereEffect;
    }

    async getData() {
      const { COSMERE } = CONFIG as unknown as {
        COSMERE: { injury: { types: CosmereInjuryTypes } };
      };
      return {
        ...(await super.getData()),
        ...formatPortrait(cosmere(this.actor), COSMERE.injury.types, translator),
      };
    }

    // Remplace les boutons d'Argon : l'initiative ne se tire pas dans ce système.
    async _getButtons() {
      return [
        {
          id: 'open-sheet',
          icon: 'fas fa-suitcase',
          label: translator.localize(`${MODULE_ID}.portrait.sheet`),
          onClick: () => void this.actor.sheet?.render(true),
        },
        {
          id: 'toggle-minimize',
          icon: 'fas fa-caret-down',
          label: translator.localize(`${MODULE_ID}.portrait.minimize`),
          onClick: () =>
            (ui as unknown as { ARGON: { toggleMinimize(): void } }).ARGON.toggleMinimize(),
        },
      ];
    }
  }

  class CosmereRestHud extends ButtonHud {
    get visible() {
      const combats = game.combats as unknown as Iterable<CombatLike>;
      return canRest(cosmere(this.actor), combats);
    }

    async _getButtons() {
      return restButtons(cosmere(this.actor));
    }
  }

  class CosmereActionPanel extends MAIN.ActionPanel {
    get label() {
      return `${MODULE_ID}.panel.actions`;
    }

    async _getButtons() {
      return [];
    }
  }

  class CosmereWeaponSets extends WeaponSets {
    // La classe d'Argon journalise une erreur à chaque rendu tant que ceci n'est pas surchargé.
    async _onSetChange() {}
  }

  const CosmereTurnPanel = defineTurnPanel(coreHud);
  const CosmereMovementHud = defineMovementPanel(coreHud);

  coreHud.definePortraitPanel(CosmerePortraitPanel);
  coreHud.defineDrawerPanel(createDrawerPanel(DRAWER));
  coreHud.defineMainPanels([CosmereActionPanel, CosmereTurnPanel]);
  coreHud.defineWeaponSets(CosmereWeaponSets);
  coreHud.defineMovementHud(CosmereMovementHud);
  coreHud.defineButtonHud(CosmereRestHud);
  coreHud.defineSupportedActorTypes(ACTOR_TYPES);
  watchTurn(CosmereTurnPanel);
  watchMovement(CosmereMovementHud);
}
