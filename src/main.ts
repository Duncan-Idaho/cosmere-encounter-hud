import { registerTokenPackHook } from './actions/token-pack';
import { watchBar } from './argon/bar';
import { watchDrawer } from './argon/drawer';
import { watchMacroDrop } from './argon/macro-drop';
import { argonTooOld, replaceModuleCheck } from './argon/module-check';
import { registerRefreshHooks } from './argon/refresh';
import { registerArgon } from './argon/register';
import { refuseCompactStyle } from './argon/style';
import { watchTooltipHover } from './argon/tooltip-hover';
import { MODULE_ID, SYSTEM_ID } from './constants';
import { registerSurgeGuard } from './movement/surge-guard';
import { watchTravel } from './movement/track';
import { registerSettings } from './settings';

Hooks.once('init', () => {
  replaceModuleCheck(CONFIG.ARGON?.CORE.CoreHud);
  registerSettings();
  registerRefreshHooks();
  // Sans attendre Argon : un pack peut être ajouté avant que le HUD soit prêt.
  if (game.system!.id === SYSTEM_ID) {
    registerTokenPackHook();
    registerSurgeGuard();
  }
});

// Émis par Argon à `ready`.
Hooks.on('argonInit', (coreHud) => {
  registerArgon(coreHud, game.system!.id);
  if (game.system!.id !== SYSTEM_ID) return;
  refuseCompactStyle();
  watchBar();
  watchDrawer();
  watchTravel();
  watchMacroDrop();
  watchTooltipHover({ root: document, manager: () => game.tooltip!, Observer: MutationObserver });
});

Hooks.once('ready', () => {
  const argon = game.modules!.get('enhancedcombathud');
  if (game.user!.isGM && argonTooOld(game.release!.generation, argon?.version)) {
    const { notifications } = ui as unknown as {
      notifications: { warn(message: string, options: object): void };
    };
    notifications.warn(`${MODULE_ID}.warning.argonTooOld`, { localize: true, permanent: true });
  }
});
