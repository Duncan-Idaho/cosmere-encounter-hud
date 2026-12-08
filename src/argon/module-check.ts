import { MODULE_ID } from '../constants';
import type { ArgonCoreHud } from '../types/argon';

/**
 * Argon exige un module nommé `enhancedcombathud-<système>`, sinon il affiche une erreur permanente.
 * Cette vérification, son seul usage de ce nom, est remplacée : si ce code tourne, le module est actif.
 * À faire avant `ready`, où Argon construit son HUD.
 */
export function replaceModuleCheck(coreHud: Pick<ArgonCoreHud, 'prototype'> | undefined): boolean {
  if (typeof coreHud?.prototype.performModuleCheck !== 'function') {
    console.warn(
      `${MODULE_ID} | Argon's CoreHud.performModuleCheck not found: Argon may report a missing system module.`,
    );
    return false;
  }
  coreHud.prototype.performModuleCheck = () => {};
  return true;
}
