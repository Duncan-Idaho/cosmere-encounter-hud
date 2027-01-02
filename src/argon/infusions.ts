/**
 * Les infusions dans le portrait (#166) : lues par `ces.infusions.by`, les gestes par les actions et l'API du socle,
 * jamais par une écriture. Un socle sans infusions, ou un personnage que l'utilisateur ne possède pas : rien.
 */
import { ENHANCED_SYSTEM_ID, MODULE_ID } from '../constants';
import { ces, warnRefused } from '../enhanced-system';
import { infusionRows, type InfusionContext, type InfusionRow } from '../infusions/model';
import { infusionReach } from '../infusions/range';
import type { Translator } from '../portrait/format';
import type { ArgonComponent } from '../types/argon';
import type { Infusion } from '../types/enhanced-system';
import { argonHud } from './hud';
import { currentTurn } from './turn-panel';

export const INFUSIONS_SETTING = 'showInfusions';

/** L'action « Réinfuser » du socle, et le compendium qui la tient pour qui ne l'a pas sur sa fiche. */
const REINFUSE = 'ces-reinfuse';
const PACK = `${ENHANCED_SYSTEM_ID}.actions`;

interface Item {
  uuid: string;
  system: { id?: string; equipped?: boolean };
  parent?: { uuid: string; name: string } | null;
}

interface Author {
  uuid: string;
  isOwner: boolean;
  statuses?: Set<string>;
  items: Iterable<Item>;
  system: {
    resources?: { inv?: { value?: number; max?: number | { value?: number } } };
    skills?: Record<string, { rank?: number } | undefined>;
  };
  useItem(item: Item): Promise<unknown>;
}

const api = () => (game.modules!.get(ENHANCED_SYSTEM_ID)?.active ? ces() : undefined);

const itemAt = (uuid: string) =>
  (globalThis as unknown as { fromUuidSync(uuid: string): Item | null }).fromUuidSync(uuid);

const socleSetting = (key: string) =>
  (game.settings as unknown as { get(scope: string, key: string): unknown }).get(
    ENHANCED_SYSTEM_ID,
    key,
  );

/** En pieds ; `null` : un lieu, ou un jeton absent de la scène. Une distance inconnue ne bloque jamais. */
function distanceTo(author: Author, { carrier, target }: Infusion): number | null {
  if (target === 'location') return null;
  const bearer = carrier.type === 'item' ? itemAt(carrier.uuid)?.parent?.uuid : carrier.uuid;
  if (!bearer) return null;
  if (bearer === author.uuid) return 0;
  try {
    const distance = api()?.positions?.distance(author.uuid, bearer) ?? Infinity;
    return Number.isFinite(distance) ? distance : null;
  } catch {
    // Pas de jeton d'où mesurer.
    return null;
  }
}

function outOfReach(author: Author, infusion: Infusion, gesture: 'reinfuse' | 'recover') {
  if (!socleSetting('infusionsInReach')) return false;
  const distance = distanceTo(author, infusion);
  if (distance === null) return false;
  const talents = [...author.items].flatMap(
    (item) => api()?.catalog?.find(item)?.infusionReach ?? [],
  );
  const bonded = gesture === 'reinfuse' || socleSetting('illusionRecovery') === 'bond';
  return distance > infusionReach(infusion.surge, talents, bonded);
}

function context(component: ArgonComponent): InfusionContext | null {
  const author = component.actor as unknown as Author | null;
  // Un adversaire que l'utilisateur ne possède pas ne montre rien ; le HUD a pu se fermer entre-temps.
  if (!author?.isOwner) return null;
  const infusions = api()?.infusions;
  if (!infusions) return null;
  const list = infusions.by(author);
  if (!list.length) return null;
  const { value = 0, max } = author.system.resources?.inv ?? {};
  const limit = typeof max === 'object' ? max.value : max;
  const { COSMERE } = CONFIG as unknown as {
    COSMERE?: { skills?: Record<string, { label?: string } | undefined> };
  };
  const bearer = (infusion: Infusion) =>
    infusion.carrier.type === 'item' ? itemAt(infusion.carrier.uuid) : null;
  return {
    infusions: list,
    investiture: { value, max: limit ?? null },
    inCombat: !!currentTurn(component)?.combat.started,
    dead: author.statuses?.has('dead') ?? false,
    outOfReach: (infusion, gesture) => outOfReach(author, infusion, gesture),
    surgeName: (surge) => game.i18n!.localize(COSMERE?.skills?.[surge]?.label ?? surge),
    holderName: (infusion) => {
      const holder = bearer(infusion)?.parent;
      return holder && holder.uuid !== author.uuid ? holder.name : null;
    },
    holds: (infusion) => {
      const item = bearer(infusion);
      return item?.parent?.uuid === author.uuid && item.system.equipped !== false;
    },
    ranks: (skill) => author.system.skills?.[skill]?.rank ?? 0,
  };
}

/** Les lignes du portrait ; vide : aucune place prise. */
export function shownInfusions(component: ArgonComponent, i18n: Translator): InfusionRow[] {
  const found = context(component);
  if (!found || !game.settings!.get(MODULE_ID, INFUSIONS_SETTING)) return [];
  return infusionRows(found, i18n);
}

async function reinfuse(author: Author): Promise<void> {
  const isAction = (item: Item) => item.system.id === REINFUSE;
  let action = [...author.items].find(isAction);
  if (!action) {
    const documents = await (
      game.packs as unknown as { get(id: string): { getDocuments(): Promise<Item[]> } | undefined }
    )
      .get(PACK)
      ?.getDocuments();
    action = documents?.find(isAction);
  }
  // Le socle ouvre sa fenêtre à la place de l'usage, puis compte l'action.
  if (action) await author.useItem(action);
}

/** Comme le bouton de la fiche du socle : ici tout ce que l'auteur peut recevoir, le reste demeure. */
async function recover(id: string): Promise<void> {
  const result = await api()?.infusions?.recover(id);
  if (result && !result.ok) warnRefused(result.refused);
}

/** `carriers` : ceux d'une infusion partagée, que l'arrêt touche tous ; 0 sinon. */
async function stop(id: string, lost: number, carriers = 0): Promise<void> {
  if (lost > 0) {
    const { DialogV2 } = foundry.applications.api as unknown as {
      DialogV2: { confirm(config: object): Promise<boolean | null> };
    };
    const confirmed = await DialogV2.confirm({
      window: { title: `${MODULE_ID}.infusions.stop` },
      content: `<p>${game.i18n!.format(
        `${MODULE_ID}.infusions.${carriers ? 'confirmStopAll' : 'confirmStop'}`,
        { points: String(lost), count: String(carriers) },
      )}</p>`,
      rejectClose: false,
    });
    if (!confirmed) return;
  }
  const result = await api()?.infusions?.end(id);
  if (result && !result.ok) warnRefused(result.refused);
}

/** Les clics de la liste, posés à chaque rendu du portrait. */
export function listenInfusions(component: ArgonComponent, rows: InfusionRow[]): void {
  for (const button of component.element.querySelectorAll<HTMLElement>('[data-ceh-gesture]')) {
    const row = rows.find(
      ({ id }) => id === button.closest<HTMLElement>('[data-infusion]')?.dataset.infusion,
    );
    const gesture = row?.gestures.find(({ id }) => id === button.dataset.cehGesture);
    button.addEventListener('click', (event) => {
      // Un clic du portrait n'a rien à faire d'un geste d'infusion.
      event.stopPropagation();
      const author = component.actor as unknown as Author | null;
      if (!author || !row || !gesture || gesture.blocked) return;
      if (gesture.id === 'stop') void stop(row.id, row.lost, row.targets.length);
      else if (gesture.id === 'reinfuse') void reinfuse(author);
      else void recover(row.id);
    });
  }
  // Une seule cible d'une infusion partagée : les points restent aux autres, rien à confirmer.
  for (const button of component.element.querySelectorAll<HTMLElement>('[data-ceh-free]')) {
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      void stop(button.dataset.cehFree!, 0);
    });
  }
}

/**
 * Le portrait suit les points, où qu'ils vivent (annonce du socle), et le combat, dont dépend ce qui va finir.
 * L'acteur et ses objets sont déjà suivis (`refresh.ts`, Argon).
 */
export function watchInfusions(): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const hud = argonHud();
      if (hud?._actor) hud.components?.portrait?.refresh();
    }, 50);
  };
  const hooks = Hooks as unknown as { on(name: string, callback: () => void): void };
  for (const name of [
    'cosmere-enhanced-system.infusionChange',
    'updateActor',
    'updateCombat',
    'createCombat',
    'deleteCombat',
    'createCombatant',
    'deleteCombatant',
  ]) {
    hooks.on(name, schedule);
  }
}
