// Le tiroir des compétences : une grille d'icônes par groupe, dans le tiroir d'Argon.
import { MODULE_ID } from '../constants';
import { rollPlotDie } from '../skills/plot-die';
import { changeCondition, conditionLevel, type ConditionActor } from '../conditions/levels';
import { calculation, formatModifier, rows, skillGroups, type SkillEntry } from '../skills/model';
import type { ArgonClasses, ArgonDrawerPanel, ArgonComponentClass } from '../types/argon';
import type { CosmereSkillActor } from '../types/cosmere';

/** Six par rangée : chaque groupe du système tient sur une ligne, sans défilement à 758 px. */
const COLUMNS = 6;

const localize = (key: string) => game.i18n!.localize(key);

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (character) => ENTITIES[character]!);

function cellLabel(skill: SkillEntry): string {
  const text = escape(calculation(skill, localize));
  const classes = skill.icon.startsWith('ceh-icon-') ? skill.icon : `fa-solid ${skill.icon}`;
  const icon = skill.img
    ? `<img src="${escape(skill.img)}" alt="">`
    : `<i class="${classes}" inert></i>`;
  const untrained = skill.untrained ? ' ceh-untrained' : '';
  return (
    `<div class="ceh-skill${untrained}" data-skill="${escape(skill.id)}" ` +
    `data-tooltip-text="${text}" aria-label="${text}">${icon}` +
    `<span class="ceh-skill-mod">${formatModifier(skill.modifier)}</span></div>`
  );
}

/** La rangée du dé d'intrigue seul : ni compétence ni modificateur. */
function plotDieLabel(): string {
  const name = escape(localize(`${MODULE_ID}.plotDie.name`));
  const hint = escape(localize(`${MODULE_ID}.plotDie.hint`));
  return (
    `<div class="ceh-plot-die" data-tooltip-text="${hint}" aria-label="${hint}">` +
    `<i class="fa-solid fa-dice-d6" inert></i><span>${name}</span></div>`
  );
}

/** Marge sous le haut de l'écran, en pixels du HUD. */
const MARGIN = 8;

/**
 * Taille du texte de l'onglet des états, en pixels du HUD. Argon l'écrit en 16, soit 6 px à l'écran sur 768 de haut : on
 * l'agrandit tant que tous les états tiennent sans défilement (une rangée : 1,65 fois le texte, plus ses marges).
 */
export function stateTextSize(room: number, count: number): number {
  const size = ((room - 50) / count - 4.2) / 1.65;
  return Math.floor(Math.min(28, Math.max(16, size)));
}

/**
 * Argon plafonne le tiroir sans tenir compte de l'échelle du HUD : la dernière rangée passe alors
 * sous un défilement. Un tiroir ouvert prend la place qu'il y a vraiment au-dessus de ses onglets.
 */
function fitHeight(drawer: HTMLElement): void {
  const toggle = drawer.querySelector<HTMLElement>('.ability-toggle');
  // Argon 5 et 6 ont plusieurs onglets (compétences, états) : celui qui est ouvert.
  const panel = [...drawer.querySelectorAll<HTMLElement>('.collapsible-panel')].find(
    (candidate) => candidate.style.maxHeight !== '0px',
  );
  if (!toggle?.offsetHeight || !panel) return;
  const { top, height } = toggle.getBoundingClientRect();
  const room = Math.floor(top / (height / toggle.offsetHeight)) - MARGIN;
  if (room <= 0) return;
  panel.style.maxHeight = `${room}px`;
  const states = panel.querySelectorAll('.drawer-toggle').length;
  if (states) panel.style.setProperty('--ceh-state-text', `${stateTextSize(room, states)}px`);
}

export function createDrawerPanel({
  DrawerPanel,
  DrawerButton,
}: ArgonClasses['DRAWER']): ArgonComponentClass<ArgonDrawerPanel> {
  class CosmereDrawerButton extends DrawerButton {
    // La fenêtre de jet du système est une ApplicationV2 : Argon ne sait pas la placer.
    get interceptDialogs() {
      return false;
    }
  }

  class CosmereDrawerPanel extends DrawerPanel {
    get classes() {
      return ['ability-menu', 'ceh-skills'];
    }

    get title() {
      return `${MODULE_ID}.drawer.title`;
    }

    // Onglet « états » d'Argon 5 et 6 (Argon 4 ne les appelle pas) : Épuisé se cumule.
    getConditionLevel(status: { id: string }) {
      // Fin d'un rendu après la fermeture du HUD : plus d'acteur.
      if (!this.actor) return null;
      return conditionLevel(this.actor as unknown as ConditionActor, status.id);
    }

    async changeCondition(status: { id: string }, delta: number) {
      if (!this.actor) return;
      await changeCondition(this.actor as unknown as ConditionActor, status.id, delta);
    }

    _expandPanel(index: number | string | null) {
      // Fin d'un rendu après la fermeture : Argon lirait `ui.ARGON.element`, devenu nul.
      if (!this.actor) return;
      super._expandPanel(index);
      fitHeight(this.element);
    }

    // Relu à chaque rendu : les valeurs suivent l'acteur.
    get categories() {
      const actor = this.actor as unknown as CosmereSkillActor | null;
      // HUD fermé pendant le rendu : pas même le dé d'intrigue.
      if (!actor) return [];
      const groups = skillGroups(actor, CONFIG.COSMERE, localize).map((group) => ({
        gridCols: `repeat(${COLUMNS}, 1fr)`,
        captions: [{ label: group.label, align: 'left' }],
        buttons: rows(group.skills, COLUMNS).map(
          (row) =>
            new CosmereDrawerButton(
              row.map((skill) => ({
                label: cellLabel(skill),
                onClick: () => void actor.rollSkill?.(skill.id),
              })),
            ),
        ),
      }));
      const plotDie = new CosmereDrawerButton([
        { label: plotDieLabel(), onClick: () => void rollPlotDie(actor, ui.ARGON?._token) },
      ]);
      return [...groups, { gridCols: '1fr', captions: [], buttons: [plotDie] }];
    }
  }

  return CosmereDrawerPanel;
}

/**
 * Argon ne redessine pas le tiroir en V13 : le faire quand l'acteur affiché, un de ses objets (un
 * pouvoir débloque une surge) ou un de ses effets change.
 */
export function watchDrawer(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void ui.ARGON?.components?.drawer?.render(), 20);
  };

  const concerns = (document: { parent?: { parent?: unknown } | null }) => {
    const actor = ui.ARGON?._actor;
    return !!actor && (document.parent === actor || document.parent?.parent === actor);
  };

  Hooks.on('updateActor', (actor) => {
    if (actor === ui.ARGON?._actor) refresh();
  });
  for (const hook of [
    'createItem',
    'updateItem',
    'deleteItem',
    'createActiveEffect',
    'updateActiveEffect',
    'deleteActiveEffect',
  ] as const) {
    Hooks.on(hook, (document: object) => {
      if (concerns(document as { parent?: { parent?: unknown } | null })) refresh();
    });
  }
}
