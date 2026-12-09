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
      const macro = (await fromUuid(uuid)) as { id: string | null } | null;
      if (!macro) return;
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
