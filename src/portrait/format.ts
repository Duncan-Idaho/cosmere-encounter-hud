import { MODULE_ID } from '../constants';
import type { CosmereActor, CosmereInjuryTypes, CosmereItem } from '../types/cosmere';

export interface Translator {
  localize(key: string): string;
  format(key: string, data: Record<string, string | number>): string;
}

export interface PortraitResource {
  id: 'hea' | 'foc' | 'inv';
  label: string;
  value: number;
  max: number;
  text: string;
}

export interface PortraitInjury {
  id: string;
  name: string;
  img: string;
  /** Type, et durée restante quand la blessure guérit. */
  detail: string;
}

export interface Portrait {
  /** Noms des voies, vide sans voie. */
  paths: string;
  resources: PortraitResource[];
  injuries: PortraitInjury[];
}

/** Types de blessure qui ne guérissent pas. */
const LASTING = ['permanent_injury', 'death'];

function resources(actor: CosmereActor, i18n: Translator): PortraitResource[] {
  return (['hea', 'foc', 'inv'] as const).flatMap((id) => {
    const value = actor.system.resources[id]?.value ?? 0;
    const max = actor.system.resources[id]?.max.value ?? 0;
    // L'investiture n'est montrée qu'à qui en a.
    if (id === 'inv' && max <= 0) return [];
    const label = i18n.localize(`${MODULE_ID}.resource.${id}`);
    return [{ id, label, value, max, text: `${value} / ${max}` }];
  });
}

/** Jours avant guérison ; `Infinity` si elle n'a pas lieu, `null` si la durée est inconnue. */
function remaining(item: CosmereItem): number | null {
  if (LASTING.includes(item.system.type ?? '')) return Infinity;
  return item.system.duration?.remaining ?? null;
}

function injuries(
  items: CosmereItem[],
  types: CosmereInjuryTypes,
  i18n: Translator,
): PortraitInjury[] {
  return items
    .filter((item) => item.type === 'injury')
    .sort((a, b) => (remaining(b) ?? 0) - (remaining(a) ?? 0))
    .map((item) => {
      const { id, name, img } = item;
      const key = item.system.type ?? '';
      const type = i18n.localize(types[key]?.label ?? key);
      const days = remaining(item);
      const detail =
        days === null || days === Infinity
          ? type
          : i18n.format(`${MODULE_ID}.injury.remaining`, { type, days });
      return { id, name, img, detail };
    });
}

/** Ce que le portrait montre de l'acteur, en plus de son image, de son nom et de ses effets. */
export function formatPortrait(
  actor: CosmereActor,
  injuryTypes: CosmereInjuryTypes,
  i18n: Translator,
): Portrait {
  const items = Array.from(actor.items);
  return {
    paths: items
      .filter((item) => item.type === 'path')
      .map((item) => item.name)
      .join(' · '),
    resources: resources(actor, i18n),
    injuries: injuries(items, injuryTypes, i18n),
  };
}
