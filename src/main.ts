import { registerTokenPackHook } from './actions/token-pack';
import { watchBar } from './argon/bar';
import { watchDrawer } from './argon/drawer';
import { watchInfusions } from './argon/infusions';
import { watchMacroDrop } from './argon/macro-drop';
import { argonTooOld, encountersUnsupported, replaceModuleCheck } from './argon/module-check';
import { registerRefreshHooks } from './argon/refresh';
import { registerArgon } from './argon/register';
import { refuseCompactStyle } from './argon/style';
import { watchTooltipHover } from './argon/tooltip-hover';
import {
  ENCOUNTERS_ID,
  ENCOUNTERS_MANIFEST,
  ENHANCED_SYSTEM_ID,
  ENHANCED_SYSTEM_MANIFEST,
  MODULE_ID,
  SYSTEM_ID,
} from './constants';
import { watchTravel } from './movement/track';
import { registerSettings } from './settings';

Hooks.once('init', () => {
  replaceModuleCheck(CONFIG.ARGON?.CORE.CoreHud);
  registerSettings();
  registerRefreshHooks();
  // Sans attendre Argon : un pack peut être ajouté avant que le HUD soit prêt.
  if (game.system!.id === SYSTEM_ID) {
    registerTokenPackHook();
  }
});

// Émis par Argon à `ready`.
Hooks.on('argonInit', (coreHud) => {
  registerArgon(coreHud, game.system!.id);
  if (game.system!.id !== SYSTEM_ID) return;
  refuseCompactStyle();
  watchBar();
  watchDrawer();
  watchInfusions();
  watchTravel();
  watchMacroDrop();
  watchTooltipHover({ root: document, manager: () => game.tooltip!, Observer: MutationObserver });
});

Hooks.once('ready', () => {
  if (!game.user!.isGM) return;
  const { notifications } = ui as unknown as {
    notifications: { warn(message: string, options: object): void };
  };
  const argon = game.modules!.get('enhancedcombathud');
  if (argonTooOld(game.release!.generation, argon?.version)) {
    notifications.warn(`${MODULE_ID}.warning.argonTooOld`, { localize: true, permanent: true });
  }
  const encounters = game.modules!.get(ENCOUNTERS_ID) as
    { version?: string; api?: object } | undefined;
  // Foundry n'installe pas une dépendance ajoutée par une mise à jour : le dire, au lieu d'un HUD vide.
  if (game.system!.id === SYSTEM_ID && !game.modules!.get(ENHANCED_SYSTEM_ID)?.active) {
    notifications.warn(`${MODULE_ID}.warning.missingEnhancedSystem`, {
      localize: true,
      format: { manifest: ENHANCED_SYSTEM_MANIFEST },
      permanent: true,
    });
  }
  if (game.system!.id === SYSTEM_ID && encountersUnsupported(encounters)) {
    notifications.warn(`${MODULE_ID}.warning.encountersUnsupported`, {
      localize: true,
      format: { version: encounters?.version ?? '?', manifest: ENCOUNTERS_MANIFEST },
      permanent: true,
    });
  }
});
