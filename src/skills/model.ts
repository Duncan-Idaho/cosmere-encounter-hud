// Les compétences d'un acteur telles que le tiroir les montre : groupes, modificateurs, calcul.
import { MODULE_ID } from '../constants';
import type { CosmereConfig, CosmereSkillActor } from '../types/cosmere';

export type Localize = (key: string) => string;

export interface SkillEntry {
  id: string;
  /** Nom affiché. */
  name: string;
  modifier: number;
  /** Rang 0. */
  untrained: boolean;
  /** Classe Font Awesome, ou `ceh-icon-…` du module. */
  icon: string;
  /** Image du pouvoir qui débloque la compétence, préférée à l'icône. */
  img?: string;
  /** Les termes du modificateur : clé ou nom, valeur. */
  terms: { label: string; value: number }[];
}

export interface SkillGroup {
  id: string;
  /** Clé de traduction. */
  label: string;
  skills: SkillEntry[];
}

/**
 * Le système n'a pas d'icône par compétence : celles du module (`ceh-icon-…`, SVG de `assets/icons/`,
 * masqués par `styles/hud.css`). `fa-star` (Font Awesome) ne sert que de repli.
 */
const ICONS: Record<string, string> = {
  agi: 'ceh-icon-feather',
  ath: 'ceh-icon-strong',
  hwp: 'ceh-icon-hammer-drop',
  lwp: 'ceh-icon-stiletto',
  stl: 'ceh-icon-hidden',
  thv: 'ceh-icon-hood',
  cra: 'ceh-icon-anvil-impact',
  ded: 'ceh-icon-brain',
  dis: 'ceh-icon-meditation',
  inm: 'ceh-icon-screaming',
  lor: 'ceh-icon-open-book',
  med: 'ceh-icon-caduceus',
  dec: 'ceh-icon-drama-masks',
  ins: 'ceh-icon-light-bulb',
  lea: 'ceh-icon-flying-flag',
  // Font Awesome (livré avec Foundry), comme avant : le choix de l'humain (#72).
  prc: 'fa-eye',
  prs: 'fa-comments',
  sur: 'ceh-icon-campfire',
};
const DEFAULT_ICON = 'fa-star';
/** L'image d'un objet auquel on n'en a pas donné. */
const NO_IMAGE = 'icons/svg/item-bag.svg';

/**
 * Physique, cognitif, spirituel (les compétences du tronc de leurs attributs), puis les surges :
 * les compétences hors tronc, seulement débloquées. Un groupe vide est omis.
 */
export function skillGroups(
  actor: CosmereSkillActor | null,
  config: CosmereConfig,
  localize: Localize,
): SkillGroup[] {
  // Le HUD peut se fermer pendant un rendu du tiroir.
  if (!actor) return [];
  const entries = Object.entries(config.skills).flatMap(([id, skillConfig]) => {
    const skill = actor.system.skills[id];
    if (!skill) return [];
    if (!skillConfig.core && !skill.unlocked) return [];
    if (skillConfig.hiddenUntilAcquired && skill.rank < 1) return [];

    const attribute = actor.system.attributes[skillConfig.attribute];
    const { value, bonus = 0, useOverride, override = 0 } = skill.mod;
    const terms = useOverride
      ? [{ label: `${MODULE_ID}.skills.override`, value: override }]
      : [
          {
            label: config.attributes[skillConfig.attribute]?.label ?? skillConfig.attribute,
            value: (attribute?.value ?? 0) + (attribute?.bonus ?? 0),
          },
          { label: `${MODULE_ID}.skills.rank`, value: skill.rank },
        ];
    if (bonus) terms.push({ label: `${MODULE_ID}.skills.bonus`, value: bonus });

    const entry: SkillEntry = {
      id,
      name: localize(skillConfig.label),
      modifier: value,
      untrained: skill.rank === 0,
      icon: ICONS[id] ?? DEFAULT_ICON,
      terms,
    };
    if (!skillConfig.core) {
      const img = actor.powers?.find((power) => power.system.skill === id)?.img;
      if (img && img !== NO_IMAGE) entry.img = img;
    }
    return [{ entry, skillConfig }];
  });

  const group = (
    id: string,
    label: string,
    test: (found: (typeof entries)[number]) => boolean,
  ) => ({
    id,
    label,
    skills: entries
      .filter(test)
      .map(({ entry }) => entry)
      .sort((a, b) => a.name.localeCompare(b.name)),
  });

  return [
    ...Object.entries(config.attributeGroups).map(([id, { label, attributes }]) =>
      group(
        id,
        label,
        ({ skillConfig }) => !!skillConfig.core && attributes.includes(skillConfig.attribute),
      ),
    ),
    group('surges', `${MODULE_ID}.skills.surges`, ({ skillConfig }) => !skillConfig.core),
  ].filter(({ skills }) => skills.length > 0);
}

export function formatModifier(value: number): string {
  return value < 0 ? `${value}` : `+${value}`;
}

/** « Nom : Attribut 2 + Rang 1 = +3 ». */
export function calculation(skill: SkillEntry, localize: Localize): string {
  const sum = skill.terms
    .map(({ label, value }, index) => {
      const operator = index === 0 ? '' : value < 0 ? ' − ' : ' + ';
      return `${operator}${localize(label)} ${index === 0 ? value : Math.abs(value)}`;
    })
    .join('');
  return `${skill.name} : ${sum} = ${formatModifier(skill.modifier)}`;
}

export function rows<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}
