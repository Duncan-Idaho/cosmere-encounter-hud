import type { ArgonHud } from '../types/argon';

/**
 * La barre suit la fiche. Argon redessine le bouton d'un item modifié, mais ne reconstruit ni le
 * panneau de frappe ni la mise en avant du jeu d'armes quand l'équipement change.
 */
export function followEquipment(): void {
  Hooks.on('updateItem', (item, changes) => {
    // `ui.ARGON` n'existe qu'avec Argon actif ; `_actor` est l'acteur affiché.
    const argon = (ui as unknown as { ARGON?: ArgonHud }).ARGON;
    if (!argon?._actor || item.parent !== argon._actor) return;
    const system = (changes as { system?: object }).system;
    if (system && ('equipped' in system || 'equip' in system)) argon.refresh();
  });
}
