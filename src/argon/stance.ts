/** La posture tenue, marquée sur la tuile de l'action qui la fait prendre (#174). Le socle dit laquelle est tenue. */
import { MODULE_ID } from '../constants';
import { ces } from '../enhanced-system';
import type { ArgonComponent } from '../types/argon';
import { itemButtons, refreshActionGray } from './action-gray';
import { argonHud } from './hud';

interface StanceButton {
  actor: unknown;
  item: { system: { id?: string } };
}

/** Certains contenus écrivent l'identifiant de l'action sans les tirets de celui du talent. */
const bare = (id: string) => id.replaceAll('-', '');

/** L'action de ce bouton est-elle celle de la posture tenue ? Seul un propriétaire du personnage le voit. */
export function holdsStance({ actor, item }: StanceButton): boolean {
  const { id } = item.system;
  if (!id || !(actor as { isOwner?: boolean } | null)?.isOwner) return false;
  const stance = ces().stance(actor as object);
  return !!stance && bare(stance) === bare(id);
}

/** Le liseré et la pastille ; l'infobulle les dit en toutes lettres. */
export function applyStance(button: ArgonComponent & StanceButton): void {
  const { element } = button;
  const held = holdsStance(button);
  element.classList.toggle('ceh-stance', held);
  element.querySelector('.ceh-stance-badge')?.remove();
  if (!held) return;
  const badge = document.createElement('span');
  badge.className = 'ceh-stance-badge fa-solid fa-shield-halved';
  badge.role = 'img';
  badge.ariaLabel = ['stance', 'stanceHeld']
    .map((key) => game.i18n!.localize(`${MODULE_ID}.tooltip.${key}`))
    .join(' ');
  element.append(badge);
}

/** Prendre ou quitter une posture n'écrit que sur l'acteur : Argon ne redessine pas ses boutons. */
export function watchStance(): void {
  const hooks = Hooks as unknown as { on(name: string, callback: (actor: object) => void): void };
  hooks.on('updateActor', (actor) => {
    const hud = argonHud();
    if (hud?._actor && hud._actor === actor) {
      refreshActionGray(itemButtons(hud as Parameters<typeof itemButtons>[0]));
    }
  });
}
