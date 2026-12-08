import { vi } from 'vitest';
import type { ArgonCoreHud } from '../src/types/argon';

/** La doublure n'a des classes d'Argon que ce que les tests regardent. */
export const asCoreHud = (coreHud: object) => coreHud as unknown as ArgonCoreHud;

/** Doublure de la classe `CoreHud` d'Argon : les classes parentes et les déclarations. */
export function fakeCoreHud() {
  class PortraitPanel {}
  class DrawerPanel {
    _expandPanel() {}
  }
  class DrawerButton {
    constructor(readonly cells: unknown[]) {}
  }
  class ActionPanel {}
  class WeaponSets {}
  class PassTurnPanel {}
  class CoreHud {
    performModuleCheck() {}
  }
  return Object.assign(CoreHud, {
    ARGON: {
      CORE: { CoreHud },
      PORTRAIT: { PortraitPanel },
      DRAWER: { DrawerPanel, DrawerButton },
      MAIN: { ActionPanel },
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
