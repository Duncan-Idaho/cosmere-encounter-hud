import { ENCOUNTERS_ID, MODULE_ID } from '../constants';
import { COST_GLYPHS } from '../actions/cost';
import { actionRows, type ActionRow } from '../combat/turn';
import {
  buildModeGrid,
  movementModes,
  remainingActions,
  type Distances,
  type ModeGrid,
} from '../movement/grid';
import { previewDistances, type PlannedMovement } from '../movement/preview';
import { effectiveSpeed } from '../movement/speed';
import { TRAVEL_FLAG } from '../movement/track';
import { readTravel, travelByMode } from '../movement/travel';
import type { ArgonComponent, ArgonCoreHud } from '../types/argon';
import type { CosmereCombatant } from '../types/cosmere';
import { currentTurn } from './turn-panel';

export interface ModeView {
  mode: string;
  /** Nom traduit. */
  label: string;
  /** Le mode choisi sur le jeton. */
  active: boolean;
  grid: ModeGrid;
}

interface MovingActor {
  system: { movement?: Record<string, { rate?: { value?: number } } | undefined> };
}

interface MovingToken {
  document: {
    movementAction?: string;
    update?(changes: { movementAction: string }): Promise<unknown>;
    parent?: { grid?: { distance?: number } } | null;
  };
}

/** Ce que le glissement en cours du jeton consommerait, par mode ; vide hors d'un glissement. */
let dragPreview: Distances = {};

type Labels = Record<string, { label?: string } | undefined>;

/** Les noms viennent du système, sinon des actions de déplacement de Foundry. */
function modeLabel(mode: string): string {
  const { COSMERE, Token } = CONFIG as unknown as {
    COSMERE?: { movement?: { types?: Labels } };
    Token?: { movement?: { actions?: Labels } };
  };
  const label = COSMERE?.movement?.types?.[mode]?.label ?? Token?.movement?.actions?.[mode]?.label;
  return label ? game.i18n!.localize(label) : mode;
}

/**
 * Les vitesses après les états, comme le fork d'Advanced Encounters les comptera. Sans son réglage (amont, ou module
 * absent) ou réglage coupé : celles de la fiche.
 */
function effectiveRates(rates: Distances, combatant: CosmereCombatant): Distances {
  const settings = game.settings as unknown as
    { settings?: Map<string, unknown>; get(scope: string, key: string): unknown } | undefined;
  const id = `${ENCOUNTERS_ID}.conditionsApplyToActions`;
  if (
    !game.modules?.get(ENCOUNTERS_ID)?.active ||
    !settings?.settings?.has(id) ||
    !settings.get(ENCOUNTERS_ID, 'conditionsApplyToActions')
  ) {
    return rates;
  }
  const penalty = Number(combatant.getFlag(ENCOUNTERS_ID, 'standUpSpeedPenalty')) || 0;
  return Object.fromEntries(
    Object.entries(rates).map(([mode, rate]) => [
      mode,
      effectiveSpeed(rate ?? 0, combatant.actor?.statuses, penalty),
    ]),
  );
}

/** Ce que montre la grille ; `null` hors d'un combat démarré où se trouve l'acteur. */
export function movementView(
  component: ArgonComponent,
  preview: Distances = dragPreview,
): ModeView[] | null {
  const turn = currentTurn(component);
  if (!turn?.combat.started) return null;
  const { combatant } = turn;
  const token = component.token as MovingToken | null | undefined;

  const movement = (component.actor as unknown as MovingActor).system.movement ?? {};
  const rates: Distances = Object.fromEntries(
    Object.entries(movement).map(([mode, data]) => [mode, data?.rate?.value ?? 0]),
  );
  const traveled = travelByMode(readTravel(combatant.getFlag(MODULE_ID, TRAVEL_FLAG)));
  const budget = (combatant.getFlag(ENCOUNTERS_ID, 'remainingMovementFromLastAction') ??
    {}) as Distances;
  const actions = remainingActions(combatant);
  const unit = token?.document.parent?.grid?.distance ?? 5;
  const active = token?.document.movementAction ?? 'walk';

  const speeds = effectiveRates(rates, combatant);

  // Les modes montrés sont ceux de la fiche : un état qui annule la vitesse vide la grille sans la retirer.
  return movementModes({ rates, traveled, budget }).map((mode) => ({
    mode,
    label: modeLabel(mode),
    active: mode === active,
    grid: buildModeGrid({
      rate: speeds[mode] ?? 0,
      traveled: traveled[mode] ?? 0,
      open: budget[mode] ?? 0,
      preview: preview[mode] ?? 0,
      actions,
      unit,
      fallbackRate: speeds.walk || rates.walk,
    }),
  }));
}

/** Les actions et réactions restantes de l'entrée en cours ; vide hors d'un combat démarré. */
export function actionsView(component: ArgonComponent): ActionRow[] {
  const turn = currentTurn(component);
  return turn?.combat.started ? actionRows(turn.combatant) : [];
}

function child(parent: HTMLElement, className: string, text?: string): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.appendChild(element);
  return element;
}

const COUNTS = ['traveled', 'open', 'potential'] as const;

const localize = (name: string) => game.i18n!.localize(`${MODULE_ID}.${name}`);

/** Un glyphe par action ou réaction ; le nombre restant est dit au survol. */
function renderGlyphs(line: HTMLElement, kind: 'action' | 'reaction', used: boolean[]): void {
  if (!used.length) return;
  const glyphs = child(line, `cosmere-glyphs cosmere-glyphs-${kind}`);
  const label = `${localize(`pips.${kind}`)} : ${used.filter((spent) => !spent).length}/${used.length}`;
  glyphs.title = label;
  glyphs.setAttribute('role', 'img');
  glyphs.setAttribute('aria-label', label);
  for (const spent of used) {
    // La police du système (*Cosmere Dingbats*) dessine `1` en flèche d'action et `r` en réaction.
    child(
      glyphs,
      `cosmere-glyph cosmere-glyph-${kind}${spent ? ' cosmere-glyph-used' : ''}`,
      kind === 'action' ? COST_GLYPHS.act1 : COST_GLYPHS.reaction,
    );
  }
}

function renderActions(element: HTMLElement, rows: ActionRow[], speed?: 'fast' | 'slow'): void {
  const block = child(element, 'cosmere-actions');
  for (const { name, actions, reactions } of rows) {
    const line = child(block, name ? 'cosmere-action-row cosmere-bonus' : 'cosmere-action-row');
    line.dataset.group = name ?? 'base';
    // Un groupe supplémentaire porte son nom ; la base dit la vitesse du tour au survol.
    if (name) child(line, 'cosmere-action-name', name).title = name;
    else if (speed) line.title = localize(`turn.${speed}`);
    renderGlyphs(line, 'action', actions);
    renderGlyphs(line, 'reaction', reactions);
  }
}

/** Un clic sur la grille d'un mode : le jeton se déplace désormais dans ce mode (comme le clic droit de Foundry). */
export function selectMode(component: ArgonComponent, mode: string): void {
  const token = component.token as MovingToken | null | undefined;
  if (!token?.document.update || (token.document.movementAction ?? 'walk') === mode) return;
  void token.document.update({ movementAction: mode });
}

function renderModes(parent: HTMLElement, view: ModeView[], choose?: (mode: string) => void): void {
  const element = child(parent, 'cosmere-modes');
  for (const { mode, label, active, grid } of view) {
    const block = child(element, active ? 'cosmere-mode cosmere-mode-active' : 'cosmere-mode');
    block.dataset.mode = mode;
    if (choose) {
      block.addEventListener('click', () => choose(mode));
    }
    child(block, 'cosmere-mode-label', label);
    const counts = child(block, 'cosmere-mode-counts');
    for (const kind of COUNTS) {
      const count = child(counts, `cosmere-count-${kind}`, String(grid[kind]));
      const name = game.i18n!.localize(`${MODULE_ID}.movement.${kind}`);
      count.title = name;
      count.setAttribute('aria-label', `${name} : ${grid[kind]}`);
    }
    if (grid.preview) {
      const count = child(counts, 'cosmere-count-preview', String(grid.preview));
      const name = game.i18n!.localize(`${MODULE_ID}.movement.preview`);
      count.title = name;
      count.setAttribute('aria-label', `${name} : ${grid.preview}`);
    }
    const columns = child(block, 'cosmere-mode-grid');
    for (const cells of grid.columns) {
      const column = child(columns, 'cosmere-mode-column');
      for (const kind of cells) child(column, `cosmere-cell cosmere-cell-${kind}`);
    }
  }
}

/**
 * La zone de déplacement d'Argon, redessinée : les actions restantes, puis une grille par mode. Argon ne la crée qu'avec un jeton.
 */
export function defineMovementPanel(coreHud: ArgonCoreHud) {
  const { MovementHud } = coreHud.ARGON;

  class CosmereMovementHud extends MovementHud {
    get visible() {
      return !!currentTurn(this)?.combat.started;
    }

    get classes() {
      return ['movement-hud', 'cosmere-movement'];
    }

    // Tout est dessiné par `updateMovement` : le gabarit d'Argon (une barre par case) ne sert pas.
    async _renderInner() {}

    /** Appelé par Argon à la fin de chaque rendu. */
    updateMovement() {
      this.element.replaceChildren();
      renderActions(this.element, actionsView(this), currentTurn(this)?.combatant.turnSpeed);
      renderModes(this.element, movementView(this) ?? [], (mode) => selectMode(this, mode));
    }

    // Argon n'y redessine que le parcours ; le mode actif et le budget changent aussi.
    onTokenUpdate() {
      this.updateMovement();
    }
  }

  return CosmereMovementHud;
}

interface DraggedToken {
  id: string;
  document: { movementAction?: string };
  _plannedMovement?: Record<string, PlannedMovement | undefined>;
}

type MovementPanelClass = ReturnType<typeof defineMovementPanel>;

/**
 * Argon ne suit ni les combattants (budget, actions, parcours), ni les vitesses de l'acteur : un seul
 * redessin, différé.
 */
export function watchMovement(panelClass: MovementPanelClass): void {
  let pending = false;
  const redraw = () => {
    pending = false;
    const argon = (
      ui as unknown as {
        ARGON?: {
          _actor?: unknown;
          components?: { movement?: unknown };
          updateSidePortraitHuds(): void;
        };
      }
    ).ARGON;
    const panel = argon?.components?.movement;
    // HUD fermé : Argon garde ses composants, sans acteur.
    if (!argon?._actor || !(panel instanceof panelClass)) return;
    (panel as InstanceType<MovementPanelClass>).updateMovement();
    argon.updateSidePortraitHuds();
  };
  const schedule = () => {
    if (pending) return;
    pending = true;
    setTimeout(redraw, 50);
  };
  const hooks = Hooks as unknown as {
    on(name: string, callback: (...args: never[]) => void): void;
  };
  // Glissement d'un jeton : Foundry rafraîchit la règle à chaque changement du trajet prévu, et une
  // dernière fois au dépôt ou à l'annulation (trajet retiré). Aucune écriture : l'affichage seul.
  hooks.on('refreshToken', (token: DraggedToken, flags: { refreshRuler?: boolean }) => {
    if (!flags?.refreshRuler) return;
    const panel = (ui as unknown as { ARGON?: { components?: { movement?: unknown } } }).ARGON
      ?.components?.movement;
    if (!(panel instanceof panelClass)) return;
    if ((panel as { token?: { id?: string } | null }).token?.id !== token.id) return;
    // « Unconstrained Movement » (MJ) : le déplacement ne dépense rien, aucun cube n'est à marquer.
    // Foundry ne l'applique qu'au MJ (le réglage, propre au client, ne change rien pour un joueur).
    const unconstrained =
      Boolean(game.user?.isGM) &&
      Boolean(
        (game.settings as unknown as { get(module: string, key: string): unknown }).get(
          'core',
          'unconstrainedMovement',
        ),
      );
    const next = unconstrained
      ? {}
      : previewDistances(
          token._plannedMovement?.[game.user!.id],
          token.document.movementAction ?? 'walk',
        );
    if (JSON.stringify(next) === JSON.stringify(dragPreview)) return;
    dragPreview = next;
    (panel as InstanceType<MovementPanelClass>).updateMovement();
  });
  for (const name of [
    'createCombat',
    'updateCombat',
    'deleteCombat',
    'createCombatant',
    'updateCombatant',
    'deleteCombatant',
    'updateActor',
    'createActiveEffect',
    'updateActiveEffect',
    'deleteActiveEffect',
  ]) {
    hooks.on(name, schedule);
  }
}
