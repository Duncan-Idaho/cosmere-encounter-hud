import {
  actionPackChoices,
  grantActionPack,
  hasActionPack,
  PACK_SETTING,
  packTargets,
  type ActionPackChoice,
} from '../actions/pack';
import { MODULE_ID } from '../constants';
import type { ArgonButton } from '../types/argon';
import type { CosmereActionActor } from '../types/cosmere';

function targetsFor(displayed: CosmereActionActor): CosmereActionActor[] {
  // Sans canvas, pas de sélection.
  const controlled = (canvas?.tokens?.controlled ?? []) as { actor: CosmereActionActor | null }[];
  const selected = controlled.flatMap((token) => (token.actor ? [token.actor] : []));
  return packTargets(displayed, selected, {
    isGM: game.user!.isGM,
    playersAllowed: game.settings!.get(MODULE_ID, PACK_SETTING),
  });
}

/** La confirmation, où se choisit le pack ; `null` si elle est fermée ou annulée. */
async function choosePack(actors: string): Promise<ActionPackChoice | null> {
  // Les compendiums d'un module inactif n'existent pas.
  const choices = actionPackChoices((compendium) => !!game.packs!.get(compendium)?.visible);
  const choice: unknown = await foundry.applications.api.DialogV2.wait({
    window: { title: `${MODULE_ID}.pack.title` },
    content: `<p>${game.i18n!.format(`${MODULE_ID}.pack.content`, { actors })}</p>`,
    buttons: [
      ...choices.map(({ key, label }) => ({ action: key, label })),
      { action: 'cancel', label: `${MODULE_ID}.pack.cancel`, default: true },
    ],
    rejectClose: false,
  });
  return choices.find(({ key }) => key === choice) ?? null;
}

async function offerActionPack(displayed: CosmereActionActor): Promise<void> {
  const targets = targetsFor(displayed);
  if (!targets.length) return;
  const names = targets.map((actor) => actor.name).join(', ');
  const choice = await choosePack(foundry.utils.escapeHTML(names));
  if (!choice) return;
  await grantActionPack(choice, targets);
  (ui as unknown as { notifications: { info(message: string): void } }).notifications.info(
    game.i18n!.format(`${MODULE_ID}.pack.done`, { pack: choice.label, actors: names }),
  );
}

/**
 * Le très petit bouton à côté de la valise ; `null` quand l'acteur a déjà un pack, ou sans acteur où
 * l'utilisateur a le droit.
 */
export function packButton(displayed: CosmereActionActor): ArgonButton | null {
  if (hasActionPack(displayed) || !targetsFor(displayed).length) return null;
  return {
    id: 'action-pack',
    icon: 'ceh-pack-icon',
    label: game.i18n!.localize(`${MODULE_ID}.pack.button`),
    onClick: () => void offerActionPack(displayed),
  };
}
