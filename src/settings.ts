import { PACK_SETTING } from './actions/pack';
import { argonHud } from './argon/hud';
import { MODULE_ID } from './constants';
import { TOOLTIPS_HIDDEN_SETTING } from './argon/tooltip-guard';
import type { TurnRights } from './combat/turn';

export const FORCE_SETTING = 'forceGrayed';

/** Les droits de l'utilisateur sur les boutons de tour grisés. */
export function turnRights(): TurnRights {
  const force = game.settings!.get(MODULE_ID, FORCE_SETTING);
  return { isGM: !!game.user?.isGM, force };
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
  game.settings!.register(MODULE_ID, TOOLTIPS_HIDDEN_SETTING, {
    name: `${MODULE_ID}.settings.${TOOLTIPS_HIDDEN_SETTING}.name`,
    hint: `${MODULE_ID}.settings.${TOOLTIPS_HIDDEN_SETTING}.hint`,
    scope: 'client',
    config: true,
    type: Boolean,
    default: false,
    onChange: () => {
      const hud = argonHud();
      if (hud?._actor) hud.refresh();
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
