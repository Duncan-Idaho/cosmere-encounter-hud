import type { CosmereActorType } from './types/cosmere';

export const MODULE_ID = 'cosmere-encounter-hud';
export const SYSTEM_ID = 'cosmere-rpg';
export const ENCOUNTERS_ID = 'cosmere-advanced-encounters';
/** Où l'installer : le fork, seul pris en charge. */
export const ENCOUNTERS_MANIFEST =
  'https://github.com/Duncan-Idaho/cosmere-advanced-encounters/releases/latest/download/module.json';
/** Le socle des règles d'état, exigé. */
export const ENHANCED_SYSTEM_ID = 'cosmere-enhanced-system';
export const ENHANCED_SYSTEM_MANIFEST =
  'https://github.com/Duncan-Idaho/cosmere-enhanced-system/releases/latest/download/module.json';
export const ACTOR_TYPES: CosmereActorType[] = ['character', 'adversary'];
