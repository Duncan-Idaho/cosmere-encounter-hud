/**
 * Ce que *Reactive Strike* permet (#144). Personnage : une arme de mêlée en main, ou à mains nues. Adversaire : en plus,
 * ses attaques à 1 action qui ont une allonge.
 */
import type { ArmedActor, HeldItem } from '../types/cosmere';
import { isUnarmedAttack, strikeItems } from './strikes';

/** L'allonge ordinaire (règles de départ : « within 5 feet of you »), dans l'unité des portées du système. */
const BASE_REACH = 5;

/** Le trait *Reach* : la portée de l'arme s'ajoute alors à l'allonge (le système l'affiche « Melee + 5 »). */
const REACH_TRAIT = 'reach';

/**
 * L'action d'un adversaire n'a pas de type d'attaque : allonge et portée ne sont que dans le texte de sa description
 * (« Attack +8; Reach 5 ft. or Range 20/60 ft.; »).
 */
const REACH = /\b(?:reach|allonge)(?:\s+(?:of|de))?\s*:?\s*(\d+(?:[.,]\d+)?)/i;
const RANGE = /\b(?:range|portée)(?:\s+(?:of|de))?\s*:?\s*\d/i;
const ATTACK = /^\s*(?:attack|attaque)\s*:?\s*\+/i;

const textOf = (item: HeldItem) =>
  (item.system.description?.value ?? '').replace(/<[^>]*>|&nbsp;/g, ' ');

const statedReach = (item: HeldItem): number | null => {
  const reach = REACH.exec(textOf(item))?.[1];
  return reach ? Number(reach.replace(',', '.')) : null;
};

/**
 * Une attaque d'adversaire à 1 action, de mêlée ou à distance : une frappe (`strike-…`), un texte d'attaque, ou un test
 * qui fait des dégâts.
 */
export function isAdversaryAttack(item: HeldItem, actor: { type?: string }): boolean {
  if (actor.type !== 'adversary' || item.type !== 'action') return false;
  if (item.isStrikeAction || isUnarmedAttack(item)) return false;
  const { id, activation, damage } = item.system;
  if (activation?.cost?.type !== 'act' || activation.cost.value !== 1) return false;
  return (
    !!id?.startsWith('strike-') ||
    ATTACK.test(textOf(item)) ||
    (activation.type === 'skill_test' && !!damage?.formula)
  );
}

/** `item` : une arme, l'attaque à mains nues ou une action. Dans le doute, une attaque d'adversaire est permise. */
export function reactiveAllowed(item: HeldItem, actor: { type?: string }): boolean {
  if (item.type === 'weapon') return item.system.attack?.type !== 'ranged';
  if (isUnarmedAttack(item)) return true;
  if (!isAdversaryAttack(item, actor)) return false;
  return statedReach(item) !== null || !RANGE.test(textOf(item));
}

/** Ce que *Reactive Strike* propose. */
export function reactiveItems(actor: ArmedActor): HeldItem[] {
  const attacks = [...actor.actions].filter((action) => isAdversaryAttack(action, actor));
  return [...strikeItems(actor), ...attacks].filter((item) => reactiveAllowed(item, actor));
}

/** L'allonge de l'arme ou de l'attaque ; `null` quand le texte d'un adversaire ne la dit pas. */
export function reactiveReach(item: HeldItem): number | null {
  if (item.type === 'weapon') {
    const { traits, attack } = item.system;
    return BASE_REACH + (traits?.[REACH_TRAIT]?.active ? (attack?.range?.value ?? 0) : 0);
  }
  return isUnarmedAttack(item) ? BASE_REACH : statedReach(item);
}
