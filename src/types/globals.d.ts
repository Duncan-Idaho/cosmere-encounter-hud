import type { ArgonClasses, ArgonComponent, ArgonCoreHud } from './argon';
import type { CosmereConfig, CosmereWeaponConfig } from './cosmere';

declare global {
  namespace CONFIG {
    /** Posé par Argon dès le chargement de son script ; absent si Argon n'est pas actif. */
    let ARGON: ArgonClasses | undefined;
    /** Posé par le système à `init`. */
    let COSMERE: CosmereConfig & CosmereWeaponConfig;
  }

  namespace ui {
    /** L'instance du HUD d'Argon, après `ready`. */
    let ARGON:
      | {
          _actor?: Actor | null;
          _token?: { document: TokenDocument } | null;
          components?: { drawer?: ArgonComponent | null };
        }
      | undefined;
  }
}

declare module '@league-of-foundry-developers/foundry-vtt-types/configuration' {
  interface SettingConfig {
    'cosmere-encounter-hud.playersCanGrantPacks': boolean;
    'cosmere-encounter-hud.hiddenActions': Record<string, string[]>;
    'cosmere-encounter-hud.forceGrayed': 'none' | 'gm' | 'all';
    'cosmere-encounter-hud.showInfusions': boolean;
  }

  namespace Hooks {
    interface HookConfig {
      argonInit: (coreHud: ArgonCoreHud) => void;
    }
  }
}
