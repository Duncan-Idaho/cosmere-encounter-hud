import { PACK_SETTING } from './actions/pack';
import { argonHud } from './argon/hud';
import { INFUSIONS_SETTING } from './argon/infusions';
import { ENCOUNTERS_ID, MODULE_ID } from './constants';
import { HIDDEN_ACTIONS_SETTING } from './argon/hidden-actions';
import type { TurnRights, UsabilityMode } from './combat/turn';

export const FORCE_SETTING = 'forceGrayed';

/** Les droits de l'utilisateur sur les boutons de tour grisés. */
export function turnRights(): TurnRights {
  const force = game.settings!.get(MODULE_ID, FORCE_SETTING);
  return { isGM: !!game.user?.isGM, force, usability: encountersUsability() };
}

/** Un réglage d'Advanced Encounters ; `undefined` sans le module, ou s'il n'a pas ce réglage. */
export function encountersSetting(key: string): unknown {
  const settings = game.settings as unknown as
    { settings?: Map<string, unknown>; get(scope: string, key: string): unknown } | undefined;
  if (
    !game.modules?.get(ENCOUNTERS_ID)?.active ||
    !settings?.settings?.has(`${ENCOUNTERS_ID}.${key}`)
  ) {
    return undefined;
  }
  return settings.get(ENCOUNTERS_ID, key);
}

/**
 * Le réglage « check action usability » d'Advanced Encounters (none, warn, block) : le HUD le suit
 * pour ce qu'un état interdit. Sans le module, ou sans ce réglage, jamais de blocage ni d'avertissement.
 */
function encountersUsability(): UsabilityMode {
  const value = encountersSetting('checkActionUsability');
  if (value === undefined) return 'none';
  return value === 'block' || value === 'none' ? value : 'warn';
}

export function registerSettings(): void {
  game.settings!.register(MODULE_ID, PACK_SETTING, {
    name: `${MODULE_ID}.settings.${PACK_SETTING}.name`,
    hint: `${MODULE_ID}.settings.${PACK_SETTING}.hint`,
    scope: 'world',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => {
      const hud = argonHud();
      if (hud?._actor) hud.refresh();
    },
  });
  // Les actions retirées de la barre par ce joueur ; se gère par l'infobulle et le bouton du HUD.
  game.settings!.register(MODULE_ID, HIDDEN_ACTIONS_SETTING, {
    scope: 'client',
    config: false,
    type: Object,
    default: {},
    onChange: () => {
      const hud = argonHud();
      if (hud?._actor) hud.refresh();
    },
  });

  game.settings!.register(MODULE_ID, INFUSIONS_SETTING, {
    name: `${MODULE_ID}.settings.${INFUSIONS_SETTING}.name`,
    hint: `${MODULE_ID}.settings.${INFUSIONS_SETTING}.hint`,
    scope: 'client',
    config: true,
    type: Boolean,
    default: true,
    onChange: () => {
      const hud = argonHud();
      if (hud?._actor) hud.components?.portrait?.refresh();
    },
  });

  game.settings!.register(MODULE_ID, FORCE_SETTING, {
    name: `${MODULE_ID}.settings.${FORCE_SETTING}.name`,
    hint: `${MODULE_ID}.settings.${FORCE_SETTING}.hint`,
    scope: 'world',
    config: true,
    type: String,
    choices: {
      none: `${MODULE_ID}.settings.${FORCE_SETTING}.none`,
      gm: `${MODULE_ID}.settings.${FORCE_SETTING}.gm`,
      all: `${MODULE_ID}.settings.${FORCE_SETTING}.all`,
    },
    default: 'gm',
    onChange: () => {
      const hud = argonHud();
      if (hud?._actor) hud.refresh();
    },
  });
}
