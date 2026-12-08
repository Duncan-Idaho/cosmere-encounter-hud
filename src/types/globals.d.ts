import type { ArgonClasses, ArgonCoreHud } from './argon';

declare global {
  namespace CONFIG {
    /** Posé par Argon dès le chargement de son script ; absent si Argon n'est pas actif. */
    let ARGON: ArgonClasses | undefined;
  }
}

declare module '@league-of-foundry-developers/foundry-vtt-types/configuration' {
  interface SettingConfig {
    'cosmere-encounter-hud.playersCanGrantPacks': boolean;
  }

  namespace Hooks {
    interface HookConfig {
      argonInit: (coreHud: ArgonCoreHud) => void;
    }
  }
}
