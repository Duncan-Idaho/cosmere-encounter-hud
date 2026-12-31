/**
 * Panneau de frappe et jeux d'armes. Les classes se définissent à `argonInit` et héritent
 * directement de celles d'Argon (gabarit et hooks déduits du nom de la parente).
 */
import { resolveDamage, type FormulaActor } from '../actions/formula';
import { MODULE_ID } from '../constants';
import { strikeReserved, useConfirmed, type StrikeMode } from '../weapons/reaction';
import { reactiveReach } from '../weapons/reactive';
import type { ArgonCoreHud, ArgonItemButton, ArgonWeaponSet } from '../types/argon';
import type { ArmedActor, HeldItem } from '../types/cosmere';
import { refusalOf } from '../conditions/states';
import { matchesLoadout, planLoadout, slotUuid, type SetSlots } from '../weapons/loadout';
import { ammoOf, strikeItems, strikeOf, strikeRanges, strikeTooltip } from '../weapons/strikes';
import { actionGray, explainGray, warnGrayed, type ActionGray } from './action-gray';
import {
  applyReaction,
  reachText,
  reactionDetails,
  reactionMode,
  reactionOf,
} from './reaction-mode';
import { fitButtonName } from './name';
import { strikeFlow, type StrikeEvent } from './strike-flow';
import { dismissTooltip, guardTooltip } from './tooltip-guard';
import { currentTurn } from './turn-panel';

const ARGON_ID = 'enhancedcombathud';

const asActor = (actor: Actor) => actor as unknown as ArmedActor;

const notifications = () =>
  (ui as unknown as { notifications: Record<'warn' | 'info', (message: string) => void> })
    .notifications;

function defineStrikeButton(coreHud: ArgonCoreHud) {
  const { ItemButton } = coreHud.ARGON.MAIN.BUTTONS;

  class CosmereStrikeButton extends ItemButton {
    private busy = false;
    /** Bouton du choix de *Reactive Strike*, y compris à son tour. */
    reactive = false;
    /** Le bouton *Strike* ou *Reactive Strike* a déjà jugé du droit de cliquer. */
    judged = false;

    private get strikeItem() {
      return this.item as unknown as HeldItem;
    }

    get quantity() {
      return ammoOf(this.strikeItem);
    }

    /**
     * Une frappe vise une cible : Argon ouvre son sélecteur avant le clic (réglage `rangepicker`) et
     * le système lit ensuite les jetons ciblés. Sans jeton, le sélecteur ne peut pas s'ouvrir ; un clic refusé ne
     * l'ouvre pas non plus, et dit aussitôt pourquoi.
     */
    get targets() {
      if (!this.judged && !this.gray.usable) return 0;
      return (this as unknown as { token?: unknown }).token ? 1 : 0;
    }

    /** Par *Reactive Strike*, l'allonge : une arme de jet frappe, elle n'est pas lancée. */
    get ranges() {
      if (this.reactive || this.mode !== 'normal') {
        return { normal: reactiveReach(this.strikeItem), long: null };
      }
      return strikeRanges(this.strikeItem);
    }

    get hasTooltip() {
      return true;
    }

    async getTooltipData() {
      const item = this.strikeItem;
      const actor = this.actor;
      const mode = this.mode;
      const TextEditor = foundry.applications.ux.TextEditor.implementation;
      const data = strikeTooltip(item, {
        config: CONFIG.COSMERE,
        localize: (key) => game.i18n!.localize(key),
        resolveFormula: () =>
          resolveDamage(
            strikeOf(item)?.system.damage,
            actor as unknown as FormulaActor,
            (f, data, o) => Roll.replaceFormulaData(f, data, o),
          ),
        description: await TextEditor.enrichHTML(item.system.description?.value ?? '', {
          relativeTo: item as unknown as Item,
          rollData: actor.getRollData(),
        }),
        reach: mode === 'normal' ? '' : reachText(item),
      });
      data.details?.unshift(...reactionDetails(this, mode));
      explainGray(data, this.gray);
      return data;
    }

    get mode(): StrikeMode {
      return reactionMode(this, this.strikeItem);
    }

    /** Une frappe coûte une action ; hors de son tour, elle peut valoir une réaction. */
    get gray(): ActionGray {
      if (this.mode !== 'normal') return { grayed: false, usable: true };
      const strike = strikeOf(this.strikeItem);
      const state = actionGray(this, 'act1', strike);
      // Les états : le même interdit que pour les actions.
      const refusal = refusalOf(currentTurn(this)?.combatant.actor, strike);
      return refusal ? { ...state, grayed: true, reason: refusal.label } : state;
    }

    applyGrayed() {
      const element = this.element;
      if (!element) return;
      element.classList.toggle('ceh-grayed', this.gray.grayed);
      applyReaction(this, this.mode);
    }

    async _renderInner() {
      await super._renderInner();
      const uuid = strikeOf(this.strikeItem)?.uuid;
      if (uuid) this.element.dataset.uuid = uuid;
      this.applyGrayed();
      this.fitName();
    }

    fitName() {
      fitButtonName(
        this,
        strikeItems(this.actor as unknown as ArmedActor).map((item) => item.name),
      );
    }

    async _onLeftClick(event?: StrikeEvent) {
      // Un bouton *Strike* ou *Reactive Strike* a déjà jugé du droit de cliquer et dit quoi payer.
      const flow = event?.cehFlow;
      if (this.busy) return;
      const gray = this.gray;
      if (!flow && !gray.usable) {
        warnGrayed(gray);
        return;
      }
      dismissTooltip(this);
      const actor = this.actor;
      let reaction = flow?.reaction ?? null;
      if (!flow && this.mode === 'reaction') reaction = reactionOf(this);
      this.busy = true;
      try {
        // Focus insuffisant, fenêtre fermée ou blocage : pas de frappe.
        if (reaction) {
          if (!(await useConfirmed(reaction, actor))) return;
          await strikeReserved(actor);
        }
        // Coût, test, dégâts et munitions : le système et Advanced Encounters s'en chargent.
        // `null` en retour (abandon, blocage) n'est pas une erreur.
        await strikeOf(this.strikeItem)?.use({ actor });
      } finally {
        this.busy = false;
      }
    }
  }

  guardTooltip(CosmereStrikeButton);
  // La méthode d'Argon ouvre d'abord son sélecteur de cibles : rien n'est dépensé avant la cible.
  strikeFlow.attack = async (item, reaction) => {
    const button = new CosmereStrikeButton({ item: item as never, inActionPanel: true });
    button.reactive = !!reaction;
    button.judged = true;
    const event = { cehFlow: { reaction } } as StrikeEvent;
    await (button as unknown as ArgonItemButton)._onPreLeftClick(event);
  };
  return CosmereStrikeButton;
}

export function defineStrikePanel(coreHud: ArgonCoreHud) {
  const { ActionPanel } = coreHud.ARGON.MAIN;
  const CosmereStrikeButton = defineStrikeButton(coreHud);

  class CosmereStrikePanel extends ActionPanel {
    get label() {
      return `${MODULE_ID}.panel.strikes`;
    }

    /** Petits boutons carrés, deux par colonne (comme les panneaux d'actions). */
    async _renderInner() {
      await super._renderInner();
      const buttons = this.buttons.map((button) => button.element);
      for (let index = 0; index < buttons.length; index += 2) {
        const column = document.createElement('div');
        column.className = 'cosmere-column cosmere-square cosmere-small';
        column.append(...buttons.slice(index, index + 2));
        this.element.append(column);
      }
    }

    async _getButtons() {
      return strikeItems(asActor(this.actor)).map(
        (item) =>
          // Une arme ou une action : Argon n'en lit que le nom et l'image.
          new CosmereStrikeButton({ item: item as never, inActionPanel: true }),
      );
    }
  }

  return CosmereStrikePanel;
}

export function defineWeaponSetsClass(coreHud: ArgonCoreHud) {
  const { WeaponSets } = coreHud.ARGON;

  class CosmereWeaponSets extends WeaponSets {
    /**
     * Comme Argon (`_getSets`), mais un emplacement qui désigne la frappe d'une arme désigne l'arme :
     * le clic l'équipe et le jeu montre son icône.
     */
    async _getSets() {
      const stored = (this.actor.getFlag(ARGON_ID as never, 'weaponSets' as never) ?? {}) as Record<
        string,
        SetSlots
      >;
      const sets = foundry.utils.mergeObject(
        await this.getDefaultSets(),
        foundry.utils.deepClone(stored),
      ) as Record<string, SetSlots>;
      const owned = [...asActor(this.actor).items];
      const resolved: Record<string, ArgonWeaponSet> = {};
      for (const [key, slots] of Object.entries(sets)) {
        const resolve = async (uuid: string | null | undefined) =>
          uuid ? ((await fromUuid(slotUuid(uuid, owned))) as unknown as HeldItem | null) : null;
        resolved[key] = {
          primary: await resolve(slots.primary),
          secondary: await resolve(slots.secondary),
        };
      }
      return resolved;
    }

    // Appelé à chaque rendu : ne rien écrire ici, sinon le HUD annulerait la fiche.
    async _onSetChange() {}

    /** Mise en avant : le jeu que la fiche porte, pas le dernier choisi. */
    async activateListeners(html: HTMLElement) {
      await super.activateListeners(html);
      const { sets } = await this.getSetData();
      const items = [...asActor(this.actor).items];
      for (const element of this.element.querySelectorAll<HTMLElement>('.weapon-set')) {
        const set = sets[element.dataset.set ?? ''];
        element.classList.toggle('active', !!set && matchesLoadout(set, items));
      }
    }

    /** Un clic équipe le jeu dans la fiche, ou le refuse en disant pourquoi. */
    async _onClick(event: Event) {
      event.preventDefault();
      event.stopPropagation();
      const key = (event.currentTarget as HTMLElement).dataset.set!;
      const actor = this.actor;
      const set = (await this.getSetData()).sets[key];
      if (!set) return;

      const plan = planLoadout(set, asActor(actor).items);
      if (!plan.ok) {
        notifications().warn(
          game.i18n!.format(`${MODULE_ID}.weapons.refused.${plan.reason}`, {
            names: plan.names.join(', '),
          }),
        );
        return;
      }
      if (!set.primary && !set.secondary) return;

      await actor.setFlag(ARGON_ID as never, 'activeWeaponSet' as never, key as never);
      if (!plan.updates.length) return;
      await asActor(actor).updateEmbeddedDocuments('Item', plan.updates);
      if (plan.stowed.length) {
        notifications().info(
          game.i18n!.format(`${MODULE_ID}.weapons.stowed`, { names: plan.stowed.join(', ') }),
        );
      }
    }
  }

  return CosmereWeaponSets;
}
