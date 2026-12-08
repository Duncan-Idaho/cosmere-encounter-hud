import type { ArgonClasses, ArgonCoreHud } from './argon';
import type { CosmereConfig } from './cosmere';

declare global {
  namespace CONFIG {
    /** Posé par Argon dès le chargement de son script ; absent si Argon n'est pas actif. */
    let ARGON: ArgonClasses | undefined;
    /** Posé par le système à `init`. */
    let COSMERE: CosmereConfig;
  }
}

declare module '@league-of-foundry-developers/foundry-vtt-types/configuration' {
  namespace Hooks {
    interface HookConfig {
      argonInit: (coreHud: ArgonCoreHud) => void;
    }
  }
}
