import { followEquipment } from './argon/follow-equipment';
import { replaceModuleCheck } from './argon/module-check';
import { registerArgon } from './argon/register';
import { SYSTEM_ID } from './constants';

Hooks.once('init', () => {
  replaceModuleCheck(CONFIG.ARGON?.CORE.CoreHud);
});

// Émis par Argon à `ready`.
Hooks.on('argonInit', (coreHud) => {
  registerArgon(coreHud, game.system!.id);
  if (game.system!.id === SYSTEM_ID) followEquipment();
});
