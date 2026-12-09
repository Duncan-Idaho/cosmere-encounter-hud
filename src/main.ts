import { registerTokenPackHook } from './actions/token-pack';
import { watchBar } from './argon/bar';
import { watchDrawer } from './argon/drawer';
import { watchMacroDrop } from './argon/macro-drop';
import { replaceModuleCheck } from './argon/module-check';
import { registerRefreshHooks } from './argon/refresh';
import { registerArgon } from './argon/register';
import { watchTooltipHover } from './argon/tooltip-hover';
import { SYSTEM_ID } from './constants';
import { registerSurgeGuard } from './movement/surge-guard';
import { watchTravel } from './movement/track';
import { watchUndoKey } from './movement/undo-key';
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
  watchBar();
  watchDrawer();
  watchTravel();
  watchUndoKey();
  watchMacroDrop();
  watchTooltipHover({ root: document, manager: () => game.tooltip!, Observer: MutationObserver });
});
