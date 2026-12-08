/** Ce que montre le panneau de frappe : armes équipées dans la fiche et attaque à mains nues. */
import { MODULE_ID } from '../constants';
import type { ArgonTooltipData } from '../types/argon';
import type { ArmedActor, CosmereWeaponConfig, HeldItem } from '../types/cosmere';

/**
 * `system.id` de l'action de base, indépendant de la langue et du nom : celui du système, puis celui
 * qu'emploie le Stormlight Handbook.
 */
export const UNARMED_IDS: readonly string[] = ['unarmed-attack', 'unarmed'];

const offHandLast = (item: HeldItem) => (item.system.equip?.hand === 'off_hand' ? 1 : 0);

/** Les armes équipées, puis l'attaque à mains nues si l'acteur l'a. */
export function strikeItems(actor: ArmedActor): HeldItem[] {
  const weapons = [...actor.items]
    .filter((item) => item.type === 'weapon' && item.system.equipped)
    .sort((a, b) => offHandLast(a) - offHandLast(b));
  const unarmed = [...actor.actions].find((action) => UNARMED_IDS.includes(action.system.id ?? ''));
  return unarmed ? [...weapons, unarmed] : weapons;
}

/**
 * L'action qu'un bouton utilise. La frappe d'une arme est recréée à chaque préparation : la relire à
 * chaque fois. Toutes ont le même `id` : seul leur `uuid` les distingue.
 */
export function strikeOf(item: HeldItem): HeldItem | null {
  return item.type === 'weapon' ? (item.strikeAction ?? null) : item;
}

export function ammoOf(item: HeldItem): number | null {
  const ammo = item.system.resources?.ammo;
  return ammo && ammo.max > 0 ? ammo.value : null;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface TooltipOptions {
  config: CosmereWeaponConfig;
  localize: (key: string) => string;
  /** Remplace les `@…` d'une formule par les valeurs de l'acteur. */
  resolveFormula: (formula: string) => string;
  /** Description déjà enrichie. */
  description: string;
}

/** `item` : une arme, ou l'action à mains nues. */
export function strikeTooltip(
  item: HeldItem,
  { config, localize, resolveFormula, description }: TooltipOptions,
): ArgonTooltipData {
  const label = (entry: { label: string } | undefined) => (entry ? localize(entry.label) : '');
  const strike = strikeOf(item);
  const { attack, equip, resources, traits } = item.system;

  const skill = strike?.system.skillTest?.resolvedSkill;
  const damage = strike?.system.damage;
  const range = attack?.range;
  const ammo = resources?.ammo;
  const grip =
    item.type !== 'weapon'
      ? undefined
      : equip?.hold === 'two_handed'
        ? config.items.equip.hold.two_handed
        : config.items.equip.hand[equip?.hand ?? 'main_hand'];

  const details: [string, string][] = [
    ['skill', label(skill ? config.skills[skill] : undefined)],
    [
      'damage',
      damage?.formula
        ? [resolveFormula(damage.formula), label(config.damageTypes[damage.type ?? ''])]
            .filter(Boolean)
            .join(' ')
        : '',
    ],
    [
      'range',
      range?.value
        ? [[range.value, range.long].filter(Boolean).join(' / '), range.unit]
            .filter(Boolean)
            .join(' ')
        : '',
    ],
    ['grip', label(grip)],
    ['ammo', ammo && ammo.max > 0 ? `${ammo.value} / ${ammo.max}` : ''],
  ];

  return {
    title: escapeHtml(item.name),
    subtitle: label(config.attack.types[attack?.type ?? '']),
    description,
    details: details
      .filter(([, value]) => value)
      .map(([key, value]) => ({ label: `${MODULE_ID}.tooltip.${key}`, value })),
    propertiesLabel: `${MODULE_ID}.tooltip.traits`,
    properties: Object.entries(traits ?? {})
      .filter(([, trait]) => trait.active)
      .map(([id, trait]) => ({
        label: [label(config.traits.weaponTraits[id]), trait.value].filter(Boolean).join(' '),
      })),
  };
}
