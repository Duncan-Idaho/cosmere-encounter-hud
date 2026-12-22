/**
 * Les actions qu'un état interdit. Recopie de `turn-states.ts` du fork d'Advanced Encounters (1.3.1.16), qui ne l'expose
 * pas : sous Unconscious, aucune action sauf deux, désignées par l'empreinte de leur identifiant (contenu sous licence).
 * Les états qui retirent des actions ou la réaction (Stunned, Surprised, Disoriented) passent par le décompte.
 */
import { sha256Hex } from '../actions/sha256';

const PREFIX = 'cosmere-advanced-encounters/unconscious:';
const ALLOWED = new Set([
  '5eb985afd04fa71b9dd53efbea01451eb34b3e1df1f4b14b5effecbe6e372912',
  '0e86b81676ecf4ab89282444e499070414a560fd9cafe5310e017ca07c43abe2',
]);

/** Une empreinte par identifiant : le grisé est relu à chaque changement du combat. */
const known = new Map<string, boolean>();

function allowedWhileUnconscious(id: string | undefined): boolean {
  if (!id) return false;
  let allowed = known.get(id);
  if (allowed === undefined) {
    allowed = ALLOWED.has(sha256Hex(PREFIX + id));
    known.set(id, allowed);
  }
  return allowed;
}

/** `id` : l'identifiant métier de l'action (`system.id`). */
export function forbiddenByStatus(
  statuses: ReadonlySet<string> | undefined,
  id: string | undefined,
): boolean {
  return !!statuses?.has('unconscious') && !allowedWhileUnconscious(id);
}
