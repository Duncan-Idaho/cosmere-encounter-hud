/**
 * Ce qu'Argon ne rafraîchit pas seul : les objets et effets d'objet montrés par le portrait, et les
 * combattants dont dépend la présence des repos.
 */
interface Owned {
  parent?: unknown;
}

interface OpenHud {
  _actor?: object | null;
  components?: { portrait?: { refresh(): void } };
  updateSidePortraitHuds(): void;
}

const openHud = () => (ui as unknown as { ARGON?: OpenHud }).ARGON;

export function registerRefreshHooks(): void {
  const hooks = Hooks as unknown as {
    on(name: string, callback: (document: Owned & { type?: string }) => void): void;
  };

  hooks.on('updateItem', (item) => {
    const hud = openHud();
    if (!hud?._actor || item.parent !== hud._actor) return;
    if (item.type === 'path' || item.type === 'injury') hud.components?.portrait?.refresh();
  });

  // Les effets posés sur l'acteur sont suivis par Argon ; pas ceux qu'un objet lui transmet.
  for (const name of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect']) {
    hooks.on(name, (effect) => {
      const hud = openHud();
      const item = effect.parent as Owned | undefined;
      if (hud?._actor && item?.parent === hud._actor) hud.components?.portrait?.refresh();
    });
  }

  for (const name of ['createCombatant', 'deleteCombatant']) {
    hooks.on(name, () => {
      const hud = openHud();
      if (hud?._actor) hud.updateSidePortraitHuds();
    });
  }
}
