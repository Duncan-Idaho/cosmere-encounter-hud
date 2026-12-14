/**
 * Règles d'un jeu d'armes appliqué à la fiche. Le système ne compte pas les mains : c'est ici que la
 * règle est posée. Le jeu gère les armes : il range celles qu'il ne contient pas (en le disant), mais
 * ne retire jamais un autre objet tenu.
 */
import type { HeldItem, EquipHand, ItemUpdate } from '../types/cosmere';

export interface Loadout {
  primary: HeldItem | null;
  secondary: HeldItem | null;
}

export type LoadoutRefusal = 'notOwned' | 'notHeld' | 'sameItem' | 'twoHanded' | 'handsFull';

export type LoadoutPlan =
  | { ok: true; updates: ItemUpdate[]; stowed: string[] }
  | { ok: false; reason: LoadoutRefusal; names: string[] };

const isWeapon = (item: HeldItem) => item.type === 'weapon';
const isTwoHanded = (item: HeldItem) => item.system.equip?.hold === 'two_handed';
const handsOf = (item: HeldItem) => (isTwoHanded(item) ? 2 : 1);
const isHeld = (item: HeldItem) => item.isEquippable() && item.system.equip?.type === 'hold';

const refuse = (reason: LoadoutRefusal, items: HeldItem[]): LoadoutPlan => ({
  ok: false,
  reason,
  names: items.map((item) => item.name),
});

/** Un emplacement de jeu, tel qu'Argon l'enregistre (uuid), ou vide. */
export type SetSlots = Partial<Record<'primary' | 'secondary', string | null>>;

const CONTAINED = /^(.+\.Item\.[^.]+)\.Item\.[^.]+$/;

/**
 * L'uuid de l'objet qu'un emplacement désigne. Argon enregistre l'uuid déposé tel quel : une frappe
 * déposée est l'action que le système génère dans l'arme (`<arme>.Item.<id>`, même id dans chaque
 * arme), absente de `actor.items`. Elle désigne l'arme qui la porte. Répare aussi les jeux déjà
 * enregistrés, sans réécrire le drapeau.
 */
export function slotUuid(uuid: string, owned: Iterable<{ uuid: string }>): string {
  const uuids = new Set([...owned].map((item) => item.uuid));
  if (uuids.has(uuid)) return uuid;
  const parent = CONTAINED.exec(uuid)?.[1];
  return parent && uuids.has(parent) ? parent : uuid;
}

/** Les écritures qui mettent la fiche dans l'état du jeu, déséquipements d'abord. */
export function planLoadout(
  { primary, secondary }: Loadout,
  items: Iterable<HeldItem>,
): LoadoutPlan {
  const owned = [...items];
  const slots: [HeldItem | null, EquipHand][] = [
    [primary, 'main_hand'],
    [secondary, 'off_hand'],
  ];
  const chosen = new Map<string, { item: HeldItem; hand: EquipHand }>();

  for (const [slotItem, hand] of slots) {
    if (!slotItem) continue;
    const item = owned.find((candidate) => candidate.uuid === slotItem.uuid);
    if (!item) return refuse('notOwned', [slotItem]);
    if (!isHeld(item)) return refuse('notHeld', [item]);
    if (chosen.has(item.id)) {
      if (!isTwoHanded(item)) return refuse('sameItem', [item]);
      continue;
    }
    chosen.set(item.id, { item, hand });
  }

  if (!chosen.size) return { ok: true, updates: [], stowed: [] };

  const twoHanded = [...chosen.values()].find(({ item }) => isTwoHanded(item));
  if (twoHanded && chosen.size > 1) return refuse('twoHanded', [twoHanded.item]);

  // Une arme toujours équipée (arme naturelle) n'occupe pas de main et ne se range pas.
  const others = owned.filter(
    (item) =>
      !chosen.has(item.id) && item.system.equipped && !item.system.alwaysEquipped && isHeld(item),
  );
  const kept = others.filter((item) => !isWeapon(item));
  const needed = [...chosen.values()]
    .map(({ item }) => item)
    .filter((item) => !item.system.alwaysEquipped)
    .concat(kept)
    .reduce((total, item) => total + handsOf(item), 0);
  if (kept.length && needed > 2) return refuse('handsFull', kept);

  const stowed = others.filter(isWeapon);
  const updates: ItemUpdate[] = stowed.map((item) => ({
    _id: item.id,
    'system.equipped': false,
  }));

  for (const { item, hand } of chosen.values()) {
    if (item.system.alwaysEquipped) continue;
    // Comme la fiche : la main ne s'écrit que pour une arme à une main.
    const withHand = isWeapon(item) && !isTwoHanded(item);
    if (item.system.equipped && (!withHand || item.system.equip?.hand === hand)) continue;
    updates.push({
      _id: item.id,
      'system.equipped': true,
      ...(withHand ? { 'system.equip.hand': hand } : {}),
    });
  }

  return { ok: true, updates, stowed: stowed.map((item) => item.name) };
}

/** Vrai quand la fiche porte déjà exactement les armes du jeu. */
export function matchesLoadout(loadout: Loadout, items: Iterable<HeldItem>): boolean {
  if (!loadout.primary && !loadout.secondary) return false;
  const plan = planLoadout(loadout, items);
  return plan.ok && plan.updates.length === 0;
}
