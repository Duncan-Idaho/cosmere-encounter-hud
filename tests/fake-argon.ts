import { vi } from 'vitest';
import type { ArgonCoreHud } from '../src/types/argon';

/** La doublure n'a des classes d'Argon que ce que les tests regardent. */
export const asCoreHud = (coreHud: object) => coreHud as unknown as ArgonCoreHud;

/** Doublure de la classe `CoreHud` d'Argon : les classes parentes et les déclarations. */
export function fakeCoreHud() {
  class PortraitPanel {}
  class DrawerPanel {}
  class ActionPanel {}
  class ItemButton {
    readonly item: unknown;
    constructor({ item }: { item: unknown }) {
      this.item = item;
    }
  }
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
      MAIN: { ActionPanel, BUTTONS: { ItemButton } },
      WeaponSets,
      PREFAB: { PassTurnPanel },
    },
    definePortraitPanel: vi.fn(),
    defineDrawerPanel: vi.fn(),
    defineMainPanels: vi.fn(),
    defineWeaponSets: vi.fn(),
    defineMovementHud: vi.fn(),
    defineSupportedActorTypes: vi.fn(),
  });
}
