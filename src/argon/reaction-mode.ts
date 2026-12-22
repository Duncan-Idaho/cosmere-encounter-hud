/** Un bouton qui frappe par *Reactive Strike* hors de son tour : son mode, sa pastille et son infobulle. */
import { COST_GLYPHS } from '../actions/cost';
import { MODULE_ID } from '../constants';
import { turnRights } from '../settings';
import type { ArgonComponent } from '../types/argon';
import type { ArmedActor, HeldItem } from '../types/cosmere';
import {
  focusCost,
  owedStrikes,
  reactiveStrikeOf,
  strikeMode,
  type StrikeMode,
} from '../weapons/reaction';
import { reactiveAllowed, reactiveReach } from '../weapons/reactive';
import { strikeOf } from '../weapons/strikes';
import { currentTurn } from './turn-panel';

const armed = (component: ArgonComponent) => component.actor as unknown as ArmedActor;

export const reactionOf = (component: ArgonComponent) => reactiveStrikeOf(armed(component));

/** Ce que vaut le clic : voir `strikeMode`. */
export function reactionMode(component: ArgonComponent, item: HeldItem): StrikeMode {
  const turn = currentTurn(component);
  if (!turn) return 'normal';
  return strikeMode({
    ...turn,
    rights: turnRights(),
    reaction: reactionOf(component),
    owed: owedStrikes.has(component.actor.uuid),
    strike: strikeOf(item),
    allowed: reactiveAllowed(item, armed(component)),
  });
}

/** Les lignes de l'infobulle, en tête : ce que la réaction coûte. */
export function reactionDetails(
  component: ArgonComponent,
  mode: StrikeMode,
): { label: string; value: string }[] {
  if (mode === 'normal') return [];
  const value =
    mode === 'owed'
      ? game.i18n!.localize(`${MODULE_ID}.tooltip.reactionPaid`)
      : game.i18n!.format(`${MODULE_ID}.tooltip.reactionCost`, {
          focus: String(focusCost(reactionOf(component)!)),
        });
  return [{ label: `${MODULE_ID}.tooltip.reaction`, value }];
}

/** L'allonge, pour l'infobulle ; rien quand elle n'est pas connue. */
export function reachText(item: HeldItem): string {
  const reach = reactiveReach(item);
  return reach === null ? '' : `${reach} ft`;
}

/** Le liseré, puis le glyphe de la réaction suivi du focus à dépenser, ou la coche d'une réaction déjà payée. */
export function applyReaction(component: ArgonComponent, mode: StrikeMode): void {
  const { element } = component;
  element.classList.toggle('ceh-reaction', mode !== 'normal');
  element.querySelector('.ceh-reaction-badge')?.remove();
  if (mode === 'normal') return;
  const badge = document.createElement('span');
  badge.className = 'ceh-reaction-badge';
  const glyph = document.createElement('span');
  glyph.className = 'ceh-reaction-glyph';
  glyph.textContent = COST_GLYPHS.reaction;
  const cost = document.createElement('span');
  if (mode === 'owed') cost.className = 'ceh-reaction-paid fa-solid fa-check';
  else {
    cost.className = 'ceh-reaction-focus';
    cost.textContent = String(focusCost(reactionOf(component)!));
  }
  badge.append(glyph, cost);
  element.append(badge);
}
