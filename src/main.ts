import { replaceModuleCheck } from './argon/module-check';
import { registerRefresh } from './argon/refresh';
import { registerArgon } from './argon/register';
import { registerSettings } from './settings';

Hooks.once('init', () => {
  replaceModuleCheck(CONFIG.ARGON?.CORE.CoreHud);
  registerSettings();
  registerRefresh();
});

// Émis par Argon à `ready`.
Hooks.on('argonInit', (coreHud) => {
  registerArgon(coreHud, game.system!.id);
});
