import { ACTOR_TYPES, MODULE_ID, SYSTEM_ID } from '../constants';
import type { ArgonCoreHud } from '../types/argon';
import { defineStrikePanel, defineWeaponSetsClass } from './weapons';

/**
 * Déclare à Argon les composants du système. Les classes sont définies ici : leurs parentes
 * n'existent qu'à `argonInit`. Chacune hérite directement d'une classe d'Argon, qui en déduit le
 * gabarit et les noms de hooks.
 */
export function registerArgon(coreHud: ArgonCoreHud, systemId: string): void {
  if (systemId !== SYSTEM_ID) return;
  const { PORTRAIT, DRAWER, MAIN } = coreHud.ARGON;

  class CosmerePortraitPanel extends PORTRAIT.PortraitPanel {}

  class CosmereDrawerPanel extends DRAWER.DrawerPanel {
    get title() {
      return `${MODULE_ID}.drawer.title`;
    }

    get categories() {
      return [];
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

  coreHud.definePortraitPanel(CosmerePortraitPanel);
  coreHud.defineDrawerPanel(CosmereDrawerPanel);
  coreHud.defineMainPanels([defineStrikePanel(coreHud), CosmereActionPanel]);
  coreHud.defineWeaponSets(defineWeaponSetsClass(coreHud));
  coreHud.defineMovementHud(null);
  coreHud.defineSupportedActorTypes(ACTOR_TYPES);
}
