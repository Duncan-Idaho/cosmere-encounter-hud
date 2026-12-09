/** Actions masquées de la barre, par acteur (uuid) : identifiants des objets. Réglage du client. */
export type HiddenActions = Record<string, string[]>;

export function hiddenOf(map: HiddenActions | null | undefined, actorUuid: string): string[] {
  const ids = map?.[actorUuid];
  return Array.isArray(ids) ? ids : [];
}

export function hide(map: HiddenActions, actorUuid: string, itemId: string): HiddenActions {
  const ids = hiddenOf(map, actorUuid);
  return ids.includes(itemId) ? map : { ...map, [actorUuid]: [...ids, itemId] };
}

/** Rétablit toutes les actions masquées de l'acteur. */
export function restore(map: HiddenActions, actorUuid: string): HiddenActions {
  const others = { ...map };
  delete others[actorUuid];
  return others;
}

export function visibleActions<T extends { id?: string }>(
  actions: Iterable<T>,
  hidden: string[],
): T[] {
  return [...actions].filter((action) => !action.id || !hidden.includes(action.id));
}
