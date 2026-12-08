import { argonHud } from './hud';

interface Owned {
  documentName?: string;
  parent?: Owned | null;
}

/** L'objet est-il à cet acteur, à quelque profondeur que ce soit ? */
export function belongsTo(item: Owned, actor: Owned | null | undefined): boolean {
  if (!actor) return false;
  for (let parent = item.parent; parent; parent = parent.parent) {
    if (parent === actor) return true;
  }
  return false;
}

/**
 * Argon ignore les objets contenus dans un objet, ne déplace pas un bouton dont le coût change, et
 * garde les instances remplacées (actions éphémères d'une arme). Tout changement d'un objet de
 * l'acteur affiché redessine donc le HUD ; `refresh` d'Argon est temporisé, et les panneaux ouverts
 * le restent.
 */
export function registerRefresh(): void {
  const redraw = (item: unknown) => {
    const hud = argonHud();
    if (belongsTo(item as Owned, hud?._actor as Owned | null | undefined)) hud!.refresh();
  };
  Hooks.on('createItem', redraw);
  Hooks.on('updateItem', redraw);
  Hooks.on('deleteItem', redraw);
}
