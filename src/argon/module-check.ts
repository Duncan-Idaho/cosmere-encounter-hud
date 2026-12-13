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

/**
 * Argon 4 ne déclare pas de version maximale de Foundry : il se charge en V14, où il faut Argon 5 ou plus.
 * Vrai quand l'Argon installé ne convient pas à la génération de Foundry.
 */
export function argonTooOld(generation: number, argonVersion: string | undefined): boolean {
  const major = Number.parseInt(argonVersion ?? '', 10);
  return generation >= 14 && Number.isFinite(major) && major < 5;
}
