import { vi } from 'vitest';
import type { ArgonCoreHud } from '../src/types/argon';

/** La doublure n'a des classes d'Argon que ce que les tests regardent. */
export const asCoreHud = (coreHud: object) => coreHud as unknown as ArgonCoreHud;

/** Doublure de la classe `CoreHud` d'Argon : les classes parentes et les déclarations. */
export function fakeCoreHud() {
  class PortraitPanel {}
  class DrawerPanel {}
  class ActionPanel {}
  class ActionButton {}
  class ItemButton {
    async _onMouseLeave() {}
    item: unknown;
    element = {};
    constructor({ item }: { item?: unknown } = {}) {
      this.item = item;
    }
  }
  class ButtonPanelButton {}
  class ButtonPanel {
    constructor(readonly options: unknown) {}
  }
  class MacroPanel {}
  class WeaponSets {}
  class PassTurnPanel {}
  class CoreHud {
    performModuleCheck() {}
  }
  return Object.assign(CoreHud, {
    ARGON: {
      CORE: { CoreHud },
      PORTRAIT: { PortraitPanel },
      DRAWER: { DrawerPanel },
      MAIN: {
        ActionPanel,
        BUTTONS: { ActionButton, ItemButton, ButtonPanelButton },
        BUTTON_PANELS: { ButtonPanel },
      },
      WeaponSets,
      PREFAB: { PassTurnPanel, MacroPanel },
    },
    definePortraitPanel: vi.fn(),
    defineDrawerPanel: vi.fn(),
    defineMainPanels: vi.fn(),
    defineWeaponSets: vi.fn(),
    defineMovementHud: vi.fn(),
    defineSupportedActorTypes: vi.fn(),
  });
}
