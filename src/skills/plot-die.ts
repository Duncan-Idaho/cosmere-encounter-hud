// Le dé d'intrigue lancé seul, hors de tout test : il ne coûte aucune action.
import { MODULE_ID } from '../constants';

/** `1dp` au nom de l'acteur, dans le mode de jet courant (celui que `toMessage` applique de lui-même). */
export async function rollPlotDie(
  actor: object,
  token: { document: TokenDocument } | null | undefined,
): Promise<void> {
  await new Roll('1dp').toMessage({
    speaker: ChatMessage.getSpeaker({ actor: actor as Actor, token: token?.document }),
    flavor: game.i18n!.localize(`${MODULE_ID}.plotDie.name`),
  });
}
