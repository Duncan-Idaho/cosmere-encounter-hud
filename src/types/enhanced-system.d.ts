/**
 * Ce que le module emploie de l'API de Cosmere Enhanced System 1.4.0 (`src/api/types.ts` au tag `v1.4.0`), écrit à la
 * main, à compléter à mesure des besoins.
 */

export type MovementMode = 'walk' | 'swim' | 'fly';

export interface Modifier {
  source: { uuid: string | null; label: string; status?: string };
  label: string;
}

export interface SpeedAnswer {
  /** Vitesse nette, en pieds. */
  value: number;
  /** Vitesse du système, bonus compris, avant les états. */
  system: number;
  movement: 'normal' | 'fixedOnly' | 'none';
  modifiers: Modifier[];
}

export interface ActorData {
  speed: Record<MovementMode, SpeedAnswer>;
  actions: { fastTurn: boolean; modifiers: Modifier[] };
}

export type StateResult =
  { ok: true } | { ok: false; refused: 'immune' | 'absent' | 'item' | 'noGM' | 'invalid' };

/** Depuis 1.11.0 : une infusion lue (`InfusionData`, plus où elle vit). */
export interface Infusion {
  id: string;
  author: string;
  surge: string;
  target: 'self' | 'character' | 'item' | 'location';
  /** `null` : sur soi, ou cible en plus (voir `parent`). */
  points: number | null;
  upkeep: {
    every?: number | { ranks: string };
    units?: 'rounds' | 'minutes';
    free?: 'always' | 'held' | 'ask';
  };
  progress: number;
  last: { combat: string | null; round: number | null; time: number | null } | null;
  parent?: string;
  location?: string;
  effect: string;
  carrier: { type: 'actor' | 'item'; uuid: string; name: string };
}

export interface CosmereEnhancedSystemApi {
  /** Absentes d'un socle antérieur aux infusions. */
  infusions?: {
    by(author: object): Infusion[];
    recover(id: string): Promise<{ ok: true } | { ok: false; refused: string }>;
    end(id: string): Promise<{ ok: true } | { ok: false; refused: string }>;
  };
  catalog?: {
    find(item: object): {
      infusionReach?: ({ feet: number } | { bond: number }) & { surges?: string[] };
    } | null;
  };
  /** Lève une erreur sans jeton d'où mesurer ; `Infinity` entre deux scènes. */
  positions?: { distance(a: string, b: string): number };
  data(actor: object): ActorData;
  /** La posture tenue : le `system.id` du talent, ou de l'action, qui la porte. */
  stance(actor: object): string | null;
  usable(actor: object, item: object): { allowed: boolean; by: Modifier | null };
  states: {
    definitions: Readonly<
      Record<string, { changes: { actions?: { fastTurn?: false }[] } } | undefined>
    >;
    has(actor: object, status: string): boolean;
    apply(actor: object, status: string, options?: { levels?: number }): Promise<StateResult>;
    remove(actor: object, target: string, options?: { levels?: number }): Promise<StateResult>;
    /** Le geste de la fiche : la fenêtre d'un état à valeur. Faux, sans rien faire : l'appelant garde son clic. */
    manage(actor: object, status: string, options?: { overlay?: boolean }): Promise<boolean>;
  };
  rules: {
    mode(rule: 'action.use'): 'manual' | 'auto';
    run(request: {
      rule: 'action.use';
      actor: string;
      data: { item: string; targets: string[] };
    }): Promise<unknown>;
  };
}
