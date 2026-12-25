/** Le socle, Cosmere Enhanced System : les règles des états. Exigé, sans repli. */
import { ENHANCED_SYSTEM_ID, MODULE_ID } from './constants';
import type { CosmereEnhancedSystemApi } from './types/enhanced-system';

/** L'API du socle, posée à son `init` : à relire à chaque appel. */
export function ces(): CosmereEnhancedSystemApi {
  return (game.modules!.get(ENHANCED_SYSTEM_ID) as unknown as { api: CosmereEnhancedSystemApi })
    .api;
}

/** Dit au joueur qu'une écriture n'a pas eu lieu (`noGM` : ni droits sur le personnage, ni MJ connecté). */
export function warnRefused(refused: string): void {
  if (refused !== 'noGM' && refused !== 'immune') return;
  (ui as unknown as { notifications: { warn(message: string): void } }).notifications.warn(
    game.i18n!.localize(`${MODULE_ID}.warning.${refused}`),
  );
}
