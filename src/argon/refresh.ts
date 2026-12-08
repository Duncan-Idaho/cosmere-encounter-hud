/**
 * Ce qu'Argon ne rafraîchit pas seul : les objets contenus dans un objet, les effets d'objet montrés
 * par le portrait, et les combattants dont dépend la présence des repos.
 */
import { argonHud } from './hud';

interface Owned {
  parent?: unknown;
}

/** L'objet est-il à cet acteur, à quelque profondeur que ce soit ? */
export function belongsTo(item: Owned, actor: object | null | undefined): boolean {
  if (!actor) return false;
  for (let parent = item.parent as Owned | null | undefined; parent;) {
    if (parent === actor) return true;
    parent = parent.parent as Owned | null | undefined;
  }
  return false;
}

export function registerRefreshHooks(): void {
  const hooks = Hooks as unknown as {
    on(name: string, callback: (document: Owned) => void): void;
  };

  // Argon ignore les objets contenus dans un objet, ne déplace pas un bouton dont le coût change, et
  // garde les instances remplacées (actions éphémères d'une arme). Tout changement d'un objet de
  // l'acteur affiché redessine donc le HUD, portrait compris ; `refresh` d'Argon est temporisé, et
  // les panneaux ouverts le restent.
  for (const name of ['createItem', 'updateItem', 'deleteItem']) {
    hooks.on(name, (item) => {
      const hud = argonHud();
      if (belongsTo(item, hud?._actor)) hud!.refresh();
    });
  }

  // Les effets posés sur l'acteur sont suivis par Argon ; pas ceux qu'un objet lui transmet.
  for (const name of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect']) {
    hooks.on(name, (effect) => {
      const hud = argonHud();
      const item = effect.parent as Owned | undefined;
      if (hud?._actor && item?.parent === hud._actor) hud.components?.portrait?.refresh();
    });
  }

  for (const name of ['createCombatant', 'deleteCombatant']) {
    hooks.on(name, () => {
      const hud = argonHud();
      if (hud?._actor) hud.updateSidePortraitHuds();
    });
  }
}
