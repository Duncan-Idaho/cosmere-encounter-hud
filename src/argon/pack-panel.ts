import {
  ACTION_PACKS,
  grantActionPack,
  PACK_SETTING,
  packTargets,
  type ActionPackId,
} from '../actions/pack';
import { MODULE_ID } from '../constants';
import type { ArgonClasses } from '../types/argon';
import type { CosmereActionActor } from '../types/cosmere';
import { icon } from './icon';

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
async function choosePack(actors: string): Promise<ActionPackId | null> {
  const choice: unknown = await foundry.applications.api.DialogV2.wait({
    window: { title: `${MODULE_ID}.pack.title` },
    content: `<p>${game.i18n!.format(`${MODULE_ID}.pack.content`, { actors })}</p>`,
    buttons: [
      ...ACTION_PACKS.map(({ id, name }) => ({ action: id, label: name })),
      { action: 'cancel', label: `${MODULE_ID}.pack.cancel`, default: true },
    ],
    rejectClose: false,
  });
  return ACTION_PACKS.find(({ id }) => id === choice)?.id ?? null;
}

async function offerActionPack(displayed: CosmereActionActor): Promise<void> {
  const targets = targetsFor(displayed);
  if (!targets.length) return;
  const names = targets.map((actor) => actor.name).join(', ');
  const id = await choosePack(foundry.utils.escapeHTML(names));
  if (!id) return;
  await grantActionPack(id, targets);
  const pack = ACTION_PACKS.find((p) => p.id === id)!.name;
  (ui as unknown as { notifications: { info(message: string): void } }).notifications.info(
    game.i18n!.format(`${MODULE_ID}.pack.done`, { pack, actors: names }),
  );
}

/** Le bouton du pack d'actions, dans la barre ; absent sans acteur où l'utilisateur a le droit. */
export function definePackPanel({ ActionPanel, BUTTONS }: ArgonClasses['MAIN']) {
  class CosmerePackButton extends BUTTONS.ActionButton {
    get label() {
      return `${MODULE_ID}.pack.button`;
    }

    get icon() {
      return icon('pack');
    }

    async _onLeftClick() {
      await offerActionPack(this.actor as unknown as CosmereActionActor);
    }
  }

  class CosmerePackPanel extends ActionPanel {
    get label() {
      return `${MODULE_ID}.pack.button`;
    }

    async _getButtons() {
      return targetsFor(this.actor as unknown as CosmereActionActor).length
        ? [new CosmerePackButton()]
        : [];
    }
  }
  return CosmerePackPanel;
}
