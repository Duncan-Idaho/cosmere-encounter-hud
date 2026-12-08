import { ACTOR_TYPES, MODULE_ID } from '../constants';
import type { CosmereActionActor, CosmereActorType } from '../types/cosmere';

/** Les packs d'actions du système, reconnus par leur `system.id`. */
export const ACTION_PACKS = [
  { id: 'basic-actions-pack', name: 'Basic Actions Pack' },
  { id: 'common-actions-pack', name: 'Common Actions Pack' },
] as const;
export type ActionPackId = (typeof ACTION_PACKS)[number]['id'];

export const PACK_SETTING = 'playersCanGrantPacks';

export interface PackRights {
  isGM: boolean;
  /** Réglage de monde. */
  playersAllowed: boolean;
}

/**
 * Les acteurs qui recevront le pack : toute la sélection quand elle compte plusieurs acteurs dont
 * celui affiché, sinon celui-ci ; parmi eux, ceux sur lesquels l'utilisateur a le droit.
 */
export function packTargets(
  displayed: CosmereActionActor,
  selected: CosmereActionActor[],
  { isGM, playersAllowed }: PackRights,
): CosmereActionActor[] {
  const unique = new Map(selected.map((actor) => [actor.uuid, actor]));
  const actors = unique.has(displayed.uuid) && unique.size > 1 ? [...unique.values()] : [displayed];
  return actors.filter(
    (actor) =>
      ACTOR_TYPES.includes(actor.type as CosmereActorType) &&
      (isGM || (playersAllowed && actor.isOwner)),
  );
}

interface PackDocument {
  system: { id?: string };
  toObject(): object;
}

/** Les actions du compendium du système. */
async function systemActions(): Promise<PackDocument[]> {
  const pack = game.packs!.get('cosmere-rpg.actions');
  return ((await pack?.getDocuments()) ?? []) as unknown as PackDocument[];
}

/**
 * Crée le pack sur chaque acteur. Le système accorde ensuite ses actions, sans doublon, puis retire
 * le pack ; la promesse est tenue avant cet octroi.
 */
export async function grantActionPack(
  id: ActionPackId,
  targets: CosmereActionActor[],
  documents: () => Promise<PackDocument[]> = systemActions,
): Promise<void> {
  const pack = (await documents()).find((document) => document.system.id === id);
  if (!pack) throw new Error(`${MODULE_ID} | ${id} not found in cosmere-rpg.actions`);
  for (const actor of targets) {
    await actor.createEmbeddedDocuments('Item', [pack.toObject()]);
  }
}

/**
 * Les actions que les deux packs accordent, d'après leurs règles (3.1.2) : le pack Common, compris
 * dans le Basic. Sans l'attaque à mains nues, que des modules remplacent par la leur.
 */
const PACK_ACTIONS = [
  'aid',
  'avoid_danger',
  'brace',
  'disengage',
  'dodge',
  'grapple',
  'shove',
  'recover',
];

/**
 * L'acteur a-t-il déjà un pack ? Le système retire le pack après l'avoir ouvert : on le reconnaît à
 * toutes ses actions ; ou au pack resté fermé parmi les objets.
 */
export function hasActionPack(actor: CosmereActionActor): boolean {
  // Ceux du Handbook n'ont pas de `system.id` : le nom les désigne alors.
  const closed = [...(actor.items as Iterable<{ name: string; system: { id?: string } }>)].some(
    (item) => ACTION_PACKS.some(({ id, name }) => item.system.id === id || item.name === name),
  );
  if (closed) return true;
  const owned = new Set([...actor.actions].map((action) => action.system.id));
  return PACK_ACTIONS.every((id) => owned.has(id));
}
