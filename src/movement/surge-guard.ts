/**
 * Advanced Encounters ouvre du déplacement en lisant la description d'une action : celle d'une surge
 * (Gravitation) parle d'un taux de vol et d'une distance, et il ajoute ces cases au budget du
 * combattant. Une surge ne donne pas de déplacement : ce garde remet le budget comme il était avant
 * l'usage d'une action de pouvoir. Le mode du jeton ne change pas (décision de l'humain).
 *
 * Le fork `Duncan-Idaho/cosmere-advanced-encounters` (même identifiant) ne lit plus le texte : il
 * n'ouvre du déplacement que pour les actions de sa liste, dont des actions de pouvoir. Avec lui, la
 * garde ne fait rien (#91). On le reconnaît à son API, pas à son numéro de version.
 */
import { ENCOUNTERS_ID } from '../constants';

export const BUDGET_FLAG = 'remainingMovementFromLastAction';

/**
 * Combien de temps l'ajout d'Advanced Encounters est attendu après `useItem` : il peut d'abord
 * demander au MJ le tour d'un boss.
 */
export const GUARD_WINDOW = 60_000;

type Budget = Record<string, number | undefined>;

interface GuardedCombatant {
  id: string | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
}

interface GuardedItem {
  type: string;
  /** Pour une action issue d'un pouvoir : le pouvoir. */
  parent?: { type?: string } | null;
}

interface GuardedCombat {
  started: boolean;
  getCombatantsByActor?(actor: unknown): Iterable<GuardedCombatant> | undefined;
}

/** Vrai pour une action issue d'une surge (un objet de type `power`). */
export function isPowerAction(item: GuardedItem): boolean {
  return item.type === 'action' && item.parent?.type === 'power';
}

/** Advanced Encounters n'ajoute que : le budget d'avant, si rien n'a diminué. */
export function undoGrowth(before: Budget, after: Budget): Budget | null {
  const modes = new Set([...Object.keys(before), ...Object.keys(after)]);
  let grew = false;
  for (const mode of modes) {
    const was = before[mode] ?? 0;
    const now = after[mode] ?? 0;
    if (now < was) return null;
    if (now > was) grew = true;
  }
  return grew ? before : null;
}

interface Pending {
  before: Budget;
  timer: ReturnType<typeof setTimeout>;
}

interface ModuleList {
  get(id: string): { api?: { registerMovement?: unknown } } | undefined;
}

/** Vrai si Advanced Encounters est le fork, qui n'ouvre du déplacement que pour sa liste. */
export function encountersRegistersMovement(modules: ModuleList | undefined): boolean {
  return typeof modules?.get(ENCOUNTERS_ID)?.api?.registerMovement === 'function';
}

/** `active` est relu à chaque usage : l'ordre des `init` entre modules n'est pas garanti. */
export function createSurgeGuard(window = GUARD_WINDOW, active: () => boolean = () => true) {
  const pending = new Map<string, Pending>();

  const release = (id: string) => {
    const entry = pending.get(id);
    if (entry) clearTimeout(entry.timer);
    pending.delete(id);
  };

  return {
    /**
     * À l'usage d'une action (`useItem`, donc après les dialogues du système, qui durent ce que
     * l'utilisateur veut) : retient le budget des combattants de l'acteur, avant qu'Advanced
     * Encounters, qui attend d'abord le combattant, ne le modifie en place.
     */
    used(combat: GuardedCombat | null | undefined, item: GuardedItem, actor: unknown): void {
      if (!combat?.started) return;
      const guarding = active();
      for (const combatant of combat.getCombatantsByActor?.(actor) ?? []) {
        if (!combatant.id) continue;
        release(combatant.id);
        if (!guarding || !isPowerAction(item)) continue;
        const before = { ...((combatant.getFlag(ENCOUNTERS_ID, BUDGET_FLAG) ?? {}) as Budget) };
        const id = combatant.id;
        pending.set(id, { before, timer: setTimeout(() => release(id), window) });
      }
    },
    /** À la mise à jour d'un combattant : retire ce qu'Advanced Encounters a ajouté au budget. */
    updated(
      combatant: GuardedCombatant,
      changes: { flags?: Record<string, Record<string, unknown> | undefined> },
    ): void {
      const entry = combatant.id ? pending.get(combatant.id) : undefined;
      const flags = changes.flags?.[ENCOUNTERS_ID];
      if (!entry || !flags) return;
      if (!(BUDGET_FLAG in flags)) {
        // Il note l'action après le budget : sans budget avant elle, il n'ajoutera rien.
        if ('actionsUsed' in flags) release(combatant.id!);
        return;
      }
      release(combatant.id!);
      const after = (combatant.getFlag(ENCOUNTERS_ID, BUDGET_FLAG) ?? {}) as Budget;
      const restored = undoGrowth(entry.before, after);
      if (restored) void combatant.setFlag(ENCOUNTERS_ID, BUDGET_FLAG, restored);
    },
  };
}

export function registerSurgeGuard(): void {
  const modules = () => game.modules as unknown as ModuleList | undefined;
  const guard = createSurgeGuard(GUARD_WINDOW, () => !encountersRegistersMovement(modules()));
  const hooks = Hooks as unknown as {
    on(name: string, callback: (...args: never[]) => unknown): void;
  };
  hooks.on('cosmere-rpg.useItem', (item: GuardedItem, options: { actor: unknown }) => {
    guard.used(game.combat as unknown as GuardedCombat, item, options.actor);
  });
  hooks.on('updateCombatant', (combatant: GuardedCombatant, changes: object) => {
    guard.updated(combatant, changes as Parameters<typeof guard.updated>[1]);
  });
}
