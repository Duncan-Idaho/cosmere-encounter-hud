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
  }
  class Effect {}
  class ButtonHud {}
  class DrawerPanel {
    _expandPanel() {}
  }
  class DrawerButton {
    constructor(readonly cells: unknown[]) {}
  }
  class ActionPanel {}
  class ItemButton {
    readonly item: unknown;
    constructor({ item }: { item: unknown }) {
      this.item = item;
    }
  }
  class WeaponSets {}
  class PassTurnPanel {}
  class ActionButton {}
  class CoreHud {
    performModuleCheck() {}
  }
  return Object.assign(CoreHud, {
    ARGON: {
      CORE: { CoreHud },
      PORTRAIT: { PortraitPanel, Effect },
      DRAWER: { DrawerPanel, DrawerButton },
      MAIN: { ActionPanel, BUTTONS: { ActionButton, ItemButton } },
      WeaponSets,
      ButtonHud,
      PREFAB: { PassTurnPanel },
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
