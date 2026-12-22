import { vi } from 'vitest';
import type { ArgonCoreHud } from '../src/types/argon';

/** La doublure n'a des classes d'Argon que ce que les tests regardent. */
export const asCoreHud = (coreHud: object) => coreHud as unknown as ArgonCoreHud;

/** Doublure de la classe `CoreHud` d'Argon : les classes parentes et les déclarations. */
export function fakeCoreHud() {
  class PortraitPanel {
    async getData() {
      return { name: 'nom', image: 'image.webp' };
    }
    async getEffects(): Promise<unknown[]> {
      return ['effet d’Argon'];
    }
  }
  class Effect {}
  class ButtonHud {}
  class DrawerPanel {
    _expandPanel() {}
  }
  class DrawerButton {
    constructor(readonly cells: unknown[]) {}
  }
  class ActionPanel {
    async _renderInner() {}
  }
  class WeaponSets {}
  class MovementHud {}
  class PassTurnPanel {}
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
  class MacroPanel {
    get classes() {
      return ['actions-container'];
    }
  }
  class CoreHud {
    performModuleCheck() {}
  }
  return Object.assign(CoreHud, {
    ARGON: {
      CORE: { CoreHud },
      PORTRAIT: { PortraitPanel, Effect },
      DRAWER: { DrawerPanel, DrawerButton },
      MAIN: {
        ActionPanel,
        BUTTONS: { ActionButton, ItemButton, ButtonPanelButton },
        BUTTON_PANELS: { ButtonPanel },
      },
      WeaponSets,
      MovementHud,
      ButtonHud,
      PREFAB: { PassTurnPanel, MacroPanel },
    },
    definePortraitPanel: vi.fn(),
    defineDrawerPanel: vi.fn(),
    defineMainPanels: vi.fn(),
    defineWeaponSets: vi.fn(),
    defineMovementHud: vi.fn(),
    defineButtonHud: vi.fn(),
    defineSupportedActorTypes: vi.fn(),
  });
}
