import { MODULE_ID } from '../constants';
import type { ArgonButton } from '../types/argon';
import { TOOLTIPS_HIDDEN_SETTING, tooltipsHidden } from './tooltip-guard';

/** Le très petit bouton à côté de la valise : cache ou réaffiche les infobulles du HUD. */
export function tooltipsButton(): ArgonButton {
  const hidden = tooltipsHidden();
  return {
    id: 'toggle-tooltips',
    icon: `fas ${hidden ? 'fa-comment-slash' : 'fa-comment'} ceh-tooltips-icon`,
    label: game.i18n!.localize(`${MODULE_ID}.${hidden ? 'tooltips.show' : 'tooltip.hide'}`),
    onClick: () => void game.settings!.set(MODULE_ID, TOOLTIPS_HIDDEN_SETTING, !hidden),
  };
}
