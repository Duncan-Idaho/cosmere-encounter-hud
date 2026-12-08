import { watchDrawer } from './argon/drawer';
import { replaceModuleCheck } from './argon/module-check';
import { registerRefreshHooks } from './argon/refresh';
import { registerArgon } from './argon/register';
import { watchTooltipHover } from './argon/tooltip-hover';
import { SYSTEM_ID } from './constants';
import { watchTravel } from './movement/track';
import { registerSettings } from './settings';

Hooks.once('init', () => {
  replaceModuleCheck(CONFIG.ARGON?.CORE.CoreHud);
  registerSettings();
  registerRefreshHooks();
});

// Émis par Argon à `ready`.
Hooks.on('argonInit', (coreHud) => {
  registerArgon(coreHud, game.system!.id);
  if (game.system!.id !== SYSTEM_ID) return;
  watchDrawer();
  watchTravel();
  watchTooltipHover({ root: document, manager: () => game.tooltip!, Observer: MutationObserver });
});
