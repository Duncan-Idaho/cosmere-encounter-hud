import { ACTOR_TYPES, MODULE_ID, SYSTEM_ID } from '../constants';
import { shownEffects, type EffectsActor } from '../portrait/effects';
import { formatPortrait, type Translator } from '../portrait/format';
import { canRest, restButtons, type CombatLike } from '../portrait/rest';
import type { ArgonCoreHud } from '../types/argon';
import { watchOwedStrikes } from '../weapons/reaction';
import { defineActionPanels } from './action-panels';
import { itemButtons, refreshActionGray } from './action-gray';
import { watchStance } from './stance';
import { createDrawerPanel } from './drawer';
import { listenInfusions, shownInfusions } from './infusions';
import { defineMovementPanel, watchMovement } from './movement-hud';
import { packButton } from './pack-button';
import { restoreButton } from './hidden-actions';
import { defineTurnPanel, watchTurn } from './turn-panel';
import { defineStrikePanel, defineWeaponSetsClass } from './weapons';
import type { CosmereActionActor, CosmereActor, CosmereInjuryTypes } from '../types/cosmere';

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
  const { PORTRAIT, DRAWER, ButtonHud } = coreHud.ARGON;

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

    // Argon rafraîchit le portrait 100 ms plus tard : le HUD peut s'être fermé entre-temps, ou se
    // fermer pendant le rendu. Ses lectures de l'acteur sont alors à éviter.
    private infusionRows: ReturnType<typeof shownInfusions> = [];

    async _renderInner() {
      await super._renderInner();
      if (this.actor) listenInfusions(this, this.infusionRows);
    }

    async getData() {
      if (!this.actor) return {};
      const { COSMERE } = CONFIG as unknown as {
        COSMERE: { injury: { types: CosmereInjuryTypes } };
      };
      const actor = cosmere(this.actor);
      const data = await super.getData();
      this.infusionRows = shownInfusions(this, translator);
      return {
        ...data,
        ...formatPortrait(actor, COSMERE.injury.types, translator),
        infusions: this.infusionRows,
      };
    }

    async getEffects() {
      if (!this.actor) return [];
      const { TextEditor } = foundry.applications.ux;
      // La forme qu'Argon donne à son composant d'effet.
      return Promise.all(
        shownEffects(this.actor as unknown as EffectsActor).map(
          async ({ img, name, uuid, description }) => ({
            img,
            name,
            uuid,
            tooltip: await TextEditor.implementation.enrichHTML(description),
          }),
        ),
      );
    }

    // Remplace les boutons d'Argon : l'initiative ne se tire pas dans ce système.
    async _getButtons() {
      if (!this.actor) return [];
      const displayed = this.actor as unknown as CosmereActionActor;
      const pack = packButton(displayed);
      const restore = restoreButton(displayed);
      return [
        {
          id: 'open-sheet',
          icon: 'fas fa-suitcase',
          label: translator.localize(`${MODULE_ID}.portrait.sheet`),
          onClick: () => void this.actor.sheet?.render(true),
        },
        ...(pack ? [pack] : []),
        ...(restore ? [restore] : []),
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

  // Le bouton macro est petit dès son premier rendu : la classe ajoutée après coup le faisait
  // passer de deux colonnes à une, en animation, à chaque sélection d'un personnage.
  class CosmereMacroPanel extends coreHud.ARGON.PREFAB.MacroPanel {
    // Argon cherche le gabarit au nom de la parente (`MacroPanel.hbs`, qui n'existe pas) : celui
    // des macros est le gabarit du panneau d'action.
    get template(): string {
      return (new coreHud.ARGON.MAIN.ActionPanel() as unknown as { template: string }).template;
    }

    get classes(): string[] {
      const inherited = Reflect.get(coreHud.ARGON.PREFAB.MacroPanel.prototype, 'classes', this);
      return [...(inherited as string[]), 'cosmere-macro-panel'];
    }
  }

  const CosmereTurnPanel = defineTurnPanel(coreHud);
  const CosmereMovementHud = defineMovementPanel(coreHud);

  coreHud.definePortraitPanel(CosmerePortraitPanel);
  coreHud.defineDrawerPanel(createDrawerPanel(DRAWER));
  coreHud.defineMainPanels([
    CosmereTurnPanel,
    defineStrikePanel(coreHud),
    ...defineActionPanels(coreHud.ARGON),
    CosmereMacroPanel,
  ]);
  coreHud.defineWeaponSets(defineWeaponSetsClass(coreHud));
  coreHud.defineMovementHud(CosmereMovementHud);
  coreHud.defineButtonHud(CosmereRestHud);
  coreHud.defineSupportedActorTypes(ACTOR_TYPES);
  watchTurn(CosmereTurnPanel);
  watchMovement(CosmereMovementHud);
  watchStance();
  watchOwedStrikes(() =>
    refreshActionGray(
      itemButtons((ui as unknown as { ARGON?: Parameters<typeof itemButtons>[0] }).ARGON),
    ),
  );
}
