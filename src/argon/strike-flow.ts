/**
 * Les boutons *Strike* et *Reactive Strike* : le système n'y lance aucune attaque, le HUD demande l'arme ou l'attaque à
 * mains nues et lance sa frappe. *Strike* n'est alors pas utilisée : la frappe coûte déjà l'action.
 */
import { MODULE_ID } from '../constants';
import type { ArmedActor, CosmereAction, CosmereActionActor, HeldItem } from '../types/cosmere';
import { isBasicStrike, isReactiveStrike } from '../weapons/reaction';
import { reactiveItems } from '../weapons/reactive';
import { strikeItems } from '../weapons/strikes';

export type StrikeEvent = MouseEvent & { cehFlow?: { reaction: HeldItem | null } };

/** Posé par le panneau de frappe : cible, puis `reaction` s'il y en a une, puis la frappe de `item`. */
export const strikeFlow: {
  attack?: (item: HeldItem, reaction: HeldItem | null) => Promise<void>;
} = {};

/** La fenêtre de choix ; `null` si elle est fermée ou annulée. */
async function chooseStrike(items: HeldItem[]): Promise<HeldItem | null> {
  const i18n = game.i18n!;
  const label = (item: HeldItem) =>
    item.system.equip?.hand === 'off_hand'
      ? i18n.format(`${MODULE_ID}.strike.offHand`, { name: item.name })
      : item.name;
  const choice: unknown = await foundry.applications.api.DialogV2.wait({
    window: { title: `${MODULE_ID}.strike.title` },
    content: `<p>${i18n.localize(`${MODULE_ID}.strike.content`)}</p>`,
    buttons: [
      ...items.map((item, index) => ({ action: `strike${index}`, label: label(item) })),
      { action: 'cancel', label: `${MODULE_ID}.strike.cancel`, default: true },
    ],
    rejectClose: false,
  });
  return items.find((_, index) => choice === `strike${index}`) ?? null;
}

/** Une frappe à la fois : un second clic ne doit rien payer de plus. */
let busy = false;

async function once(run: () => Promise<void>): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    await run();
  } finally {
    busy = false;
  }
}

/** Frappe avec `item`, sans demander ; `reaction` est à payer d'abord. */
export const strikeWith = (item: HeldItem, reaction: HeldItem | null) =>
  once(async () => strikeFlow.attack?.(item, reaction));

/**
 * `false` : ce n'est pas une de ces actions, ou l'acteur n'a rien pour *Strike* ; l'utiliser comme d'habitude. Sans rien de
 * permis, *Reactive Strike* le dit et ne dépense rien.
 */
export async function strikeFromAction(
  action: CosmereAction,
  actor: CosmereActionActor,
): Promise<boolean> {
  const reactive = isReactiveStrike(action);
  if (!reactive && !isBasicStrike(action)) return false;
  const { attack } = strikeFlow;
  if (!attack) return false;
  const items = (reactive ? reactiveItems : strikeItems)(actor as unknown as ArmedActor);
  if (!items.length) {
    if (reactive) {
      const { notifications } = ui as unknown as { notifications: { warn(message: string): void } };
      notifications.warn(game.i18n!.localize(`${MODULE_ID}.strike.noReactive`));
    }
    return reactive;
  }
  await once(async () => {
    const item = items.length === 1 ? items[0]! : await chooseStrike(items);
    if (item) await attack(item, reactive ? (action as unknown as HeldItem) : null);
  });
  return true;
}
