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

export interface CosmereEnhancedSystemApi {
  data(actor: object): ActorData;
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
