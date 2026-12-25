/**
 * « Se relever » est une action du socle, que le personnage porte. En manuel, le défaut du socle, rien ne joue ce qu'elle
 * fait : comme Advanced Encounters pour son bouton, ce clic est le geste, et demande la règle.
 */
import { ces, warnRefused } from '../enhanced-system';
import { SYSTEM_ID } from '../constants';

export const STAND_UP = 'ces-stand-up';
const USE_ITEM = `${SYSTEM_ID}.useItem`;

interface UsedItem {
  uuid: string;
}

/** Les acteurs dont l'action est en cours : deux clics avant le retrait de l'état ne l'utilisent qu'une fois. */
const pending = new Set<string>();

export async function standUp(
  actor: { uuid: string },
  action: { uuid: string },
  use: () => Promise<unknown>,
): Promise<void> {
  if (pending.has(actor.uuid)) return;
  pending.add(actor.uuid);
  const hooks = Hooks as unknown as {
    on(name: string, callback: (item: UsedItem) => void): number;
    off(name: string, id: number): void;
  };
  let used = false;
  const id = hooks.on(USE_ITEM, (item) => {
    if (item.uuid === action.uuid) used = true;
  });
  try {
    await use();
    // Refusé (debout, Restrained…) ou annulé : le socle l'a dit, rien à jouer.
    if (!used) return;
    const users = game.users as unknown as { activeGM?: object | null } | undefined;
    if (!users?.activeGM) return warnRefused('noGM');
    if (ces().rules.mode('action.use') !== 'manual') return;
    await ces().rules.run({
      rule: 'action.use',
      actor: actor.uuid,
      data: { item: action.uuid, targets: [] },
    });
  } finally {
    hooks.off(USE_ITEM, id);
    pending.delete(actor.uuid);
  }
}
