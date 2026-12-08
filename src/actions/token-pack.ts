/**
 * Contourne un défaut du système (3.1.2) : sur l'acteur d'un jeton non lié, Foundry donne
 * l'`ActorDelta` pour parent au hook `createItem`, et la condition de l'événement `add-to-actor`
 * attend un acteur. Un pack d'actions y reste fermé. Le module le termine alors à sa place.
 */

export interface PackRule {
  event: string;
  disabled?: boolean;
  handler: {
    type: string;
    pickOne?: boolean;
    /** `grant-items` : `{ uuid }` ; `remove-items` : des uuid. */
    items?: ({ uuid: string } | string)[];
  };
}

interface Reference {
  type: string;
  name: string;
  system: { id?: string };
}

interface GrantedDocument extends Reference {
  toObject(): object;
}

export interface PackItem {
  type: string;
  name: string;
  system: { id?: string; events?: { filter(test: (rule: PackRule) => boolean): PackRule[] } };
  parent: {
    documentName: string;
    items: Iterable<Reference>;
    createEmbeddedDocuments(type: 'Item', data: object[]): Promise<unknown>;
  } | null;
  delete(): Promise<unknown>;
}

type Resolve = (uuid: string) => Promise<GrantedDocument | null>;

/** Le système accorde et retire d'après le type, puis `system.id`, sinon le nom. */
const same = (a: Reference, b: Reference) =>
  a.type === b.type &&
  (a.system.id && b.system.id ? a.system.id === b.system.id : a.name === b.name);

/** Ce qu'un pack d'actions accorde : des actions, et au plus l'arme « à mains nues » avec elles. */
const PACK_CONTENT = ['action', 'weapon'];

/**
 * Termine un pack d'actions : un objet qui, à son ajout, accorde des actions (et des armes), sans
 * choix, et se retire lui-même. Tout autre objet est laissé tel quel.
 */
export async function completeActionPack(
  item: PackItem,
  handledBySystem: () => boolean | Promise<boolean>,
  resolve: Resolve,
): Promise<void> {
  const actor = item.parent;
  if (actor?.documentName !== 'Actor' || !item.system.events) return;
  const rules = item.system.events.filter(
    (rule) => rule.event === 'add-to-actor' && !rule.disabled,
  );
  const grants = rules.filter((rule) => rule.handler.type === 'grant-items');
  const removals = rules.filter((rule) => rule.handler.type === 'remove-items');
  if (!grants.length || !removals.length) return;
  if (grants.some((rule) => rule.handler.pickOne)) return;
  if (await handledBySystem()) return;

  const referenced = async (from: PackRule[]) => {
    const uuids = from.flatMap((rule) =>
      (rule.handler.items ?? []).map((entry) => (typeof entry === 'string' ? entry : entry.uuid)),
    );
    return (await Promise.all(uuids.map(resolve))).filter((found) => found !== null);
  };

  if (!(await referenced(removals)).some((removed) => same(removed, item))) return;
  const granted = await referenced(grants);
  if (!granted.some((document) => document.type === 'action')) return;
  if (granted.some((document) => !PACK_CONTENT.includes(document.type))) return;

  const owned = [...actor.items];
  const missing = granted.filter(
    (document, index) =>
      granted.findIndex((other) => same(document, other)) === index &&
      !owned.some((other) => same(document, other)),
  );
  if (missing.length) {
    await actor.createEmbeddedDocuments(
      'Item',
      missing.map((document) => document.toObject()),
    );
  }
  await item.delete();
}

type Condition = (item: PackItem, options: object) => boolean | Promise<boolean>;

export function registerTokenPackHook(): void {
  const hooks = Hooks as unknown as {
    on(
      name: 'createItem',
      callback: (item: PackItem, options: object, userId: string) => void,
    ): void;
  };
  hooks.on('createItem', (item, options, userId) => {
    // Comme le système : seul l'utilisateur qui ajoute l'objet exécute ses événements.
    if (userId !== game.user!.id) return;
    const events = (
      CONFIG.COSMERE as unknown as {
        items?: { events?: { types?: Record<string, { condition?: Condition }> } };
      }
    ).items?.events?.types;
    const condition = events?.['add-to-actor']?.condition;
    if (!condition) return;
    void completeActionPack(
      item,
      () => condition(item, options),
      async (uuid) => (await fromUuid(uuid)) as unknown as GrantedDocument | null,
    );
  });
}
