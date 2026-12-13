/**
 * Déposer une macro sur le panneau des macros d'Argon (#51) : elle rejoint la barre de macros de
 * l'utilisateur (la source du panneau) dans la première case libre, et le panneau s'ouvre.
 */
import { argonHud } from './hud';

const SLOTS = 50;
/** Identifiant du panneau déroulant d'Argon (clé de son état), lu sur le bouton du panneau de macros. */
function dropdownId(hud: {
  components?: { main?: { constructor: { name: string }; buttons?: unknown[] }[] };
}) {
  const panel = hud.components?.main?.find((p) => /MacroPanel$/.test(p.constructor.name));
  return (panel?.buttons?.[0] as { panel?: { id?: string } } | undefined)?.panel?.id;
}

export function firstFreeSlot(hotbar: Record<string, string>): number | null {
  for (let slot = 1; slot <= SLOTS; slot++) if (!hotbar[String(slot)]) return slot;
  return null;
}

/** L'uuid d'une macro dans les données d'un glisser-déposer de Foundry. */
export function macroUuid(text: string): string | null {
  try {
    const data = JSON.parse(text) as { type?: string; uuid?: string };
    return data.type === 'Macro' && data.uuid ? data.uuid : null;
  } catch {
    return null;
  }
}

export interface MacroDropHost {
  hotbar: Record<string, string>;
  assign(macro: { id: string | null }, slot: number): Promise<void>;
  open(): void;
}

export async function dropMacro(macro: { id: string | null }, host: MacroDropHost): Promise<void> {
  if (!Object.values(host.hotbar).includes(macro.id ?? '')) {
    const slot = firstFreeSlot(host.hotbar);
    if (slot === null) return;
    await host.assign(macro, slot);
  }
  host.open();
}

interface WorldOrPackMacro {
  id: string | null;
  pack?: string | null;
}

interface WorldMacro {
  id: string | null;
  _stats?: { compendiumSource?: string | null };
}

interface MacroApi {
  macros: {
    find(f: (m: WorldMacro) => boolean): WorldMacro | undefined;
    fromCompendium(m: unknown): object;
  };
}

/**
 * La macro du monde déjà importée depuis ce compendium. La source se lit dans `_stats` :
 * Foundry 14 n'a plus `flags.core.sourceId`, et le lire en 13 avertit.
 */
export function importedMacro(
  macros: Pick<MacroApi['macros'], 'find'>,
  uuid: string,
): WorldMacro | undefined {
  return macros.find((m) => m._stats?.compendiumSource === uuid);
}

/**
 * La barre de macros ne range que des macros du monde : une macro de compendium y est d'abord
 * importée (une fois : `fromCompendium` note la source dans `_stats.compendiumSource`).
 */
async function worldMacro(macro: WorldOrPackMacro, uuid: string): Promise<{ id: string | null }> {
  if (!macro.pack) return macro;
  const world = game as unknown as MacroApi;
  const known = importedMacro(world.macros, uuid);
  if (known) return known;
  return (await Macro.create(world.macros.fromCompendium(macro) as never)) as { id: string | null };
}

interface DropUser {
  hotbar: Record<string, string>;
  assignHotbarMacro(macro: unknown, slot: number): Promise<unknown>;
}

const PANEL = '.cosmere-macro-panel';

export function watchMacroDrop(root: Document = document): void {
  root.addEventListener('dragover', (event) => {
    if ((event.target as Element | null)?.closest?.(PANEL)) event.preventDefault();
  });
  root.addEventListener('drop', (event) => {
    if (!(event.target as Element | null)?.closest?.(PANEL)) return;
    const uuid = macroUuid(event.dataTransfer?.getData('text/plain') ?? '');
    if (!uuid) return;
    event.preventDefault();
    void (async () => {
      const found = (await fromUuid(uuid)) as WorldOrPackMacro | null;
      if (!found) return;
      const macro = await worldMacro(found, uuid);
      const user = game.user as unknown as DropUser;
      await dropMacro(macro, {
        hotbar: user.hotbar,
        assign: async (m, slot) => void (await user.assignHotbarMacro(m, slot)),
        open: () => {
          const hud = argonHud();
          const state = hud?.getState?.();
          const id = hud && dropdownId(hud);
          if (!hud || !state || !id) return;
          // Argon relit `subPanels` (une case par page de macros) : sans elle la restauration échoue.
          state[id] = { visible: true, subPanels: [true, true, true, true, true] };
          hud.refresh();
        },
      });
    })();
  });
}
