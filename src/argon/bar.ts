/**
 * Ajuste la barre à la place disponible : du début de la barre à la saisie de conversation ou à la
 * barre latérale, divisée par l'échelle d'Argon (#27). Les messages passagers ne comptent pas.
 * Argon rend les composants sans signaler la fin et n'écoute pas le redimensionnement : le calcul
 * est différé, puis refait quand ce qui précède la barre, l'échelle ou les obstacles changent.
 */
import { allocateColumns, barLimit, type Rect } from '../layout/bar';
import type { ArgonActionPanel, ArgonComponent } from '../types/argon';
import { itemButtons } from './action-gray';
import { watchFonts } from './name';
import type { CostPanel } from './action-panels';

/** Hauteur d'un panneau et de son titre, et marge avant l'obstacle (pixels du HUD). */
const BAR_HEIGHT = 310;
const MARGIN = 8;

interface Hud {
  element?: HTMLElement | null;
  components?: {
    main?: ArgonActionPanel[];
    portrait?: ArgonComponent;
    movement?: ArgonComponent | null;
    buttonHud?: ArgonComponent | null;
  };
}

const hud = () => (ui as unknown as { ARGON?: Hud }).ARGON;

const isCostPanel = (panel: object): panel is CostPanel => 'cosmereCost' in panel;

function obstacle(selector: string): Rect | null {
  const element = document.querySelector(selector);
  if (!element) return null;
  const style = getComputedStyle(element);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return null;
  }
  return element.getBoundingClientRect();
}

/** La place des panneaux de coût, en pixels du HUD ; `null` sans barre à l'écran. */
function room(root: HTMLElement, bar: HTMLElement, others: HTMLElement[]): number | null {
  // Lus dans le style posé par Argon, pas dans le rendu : une transition les ferait mentir.
  const scale = Number(/scale\(([\d.]+)\)/.exec(root.style.transform)?.[1] ?? 1);
  if (!bar.offsetWidth && !bar.offsetHeight) return null;
  const start = root.getBoundingClientRect().left + bar.offsetLeft * scale;
  const bottom = window.innerHeight - (parseFloat(root.style.bottom) || 0);
  const { limit } = barLimit(
    { top: bottom - BAR_HEIGHT * scale, bottom },
    start,
    {
      conversation: obstacle('#chat-notifications #chat-message'),
      sidebar: obstacle('#sidebar'),
    },
    window.innerWidth,
  );
  const taken = others.reduce((width, element) => width + element.offsetWidth, 0);
  return (limit - start) / scale - taken - MARGIN;
}

let sizes: ResizeObserver | undefined;
let styles: MutationObserver | undefined;
const watched = new WeakSet<Element>();

/** Suit ce qui déplace le début de la barre ou change sa place, sans écouteur propre d'Argon. */
function watch(root: HTMLElement, others: HTMLElement[]): void {
  sizes ??= new ResizeObserver(() => scheduleBarFit());
  styles ??= new MutationObserver(() => scheduleBarFit());
  const { portrait, movement, buttonHud } = hud()!.components!;
  const preceding = [portrait, movement, buttonHud].flatMap((c) => (c ? [c.element] : []));
  for (const element of [...preceding, ...others]) {
    if (watched.has(element)) continue;
    watched.add(element);
    sizes.observe(element);
  }
  // L'échelle et la position (Argon), la marge du portrait.
  for (const element of [root, ...(portrait ? [portrait.element] : [])]) {
    styles.observe(element, { attributes: true, attributeFilter: ['style'] });
  }
}

async function fit(): Promise<void> {
  const argon = hud();
  const main = argon?.components?.main ?? [];
  const root = argon?.element;
  const bar = root?.querySelector<HTMLElement>('.action-hud');
  if (!root || !bar) return;

  const costs: CostPanel[] = [];
  const others: HTMLElement[] = [];
  for (const panel of main) {
    if (!panel.element.isConnected) continue;
    if (isCostPanel(panel)) {
      // Sans bouton visible, Argon masque le panneau : il ne prend pas de place.
      if (panel.actionCount) costs.push(panel);
      continue;
    }
    others.push(panel.element);
  }
  watch(root, others);

  const available = room(root, bar, others);
  if (available === null) return;
  const columns = allocateColumns(
    costs.map((panel) => ({ cost: panel.cosmereCost, count: panel.actionCount })),
    available,
  );
  await Promise.all(costs.map((panel, index) => panel.arrange(columns[index]!)));
  // La police du HUD a pu arriver depuis le dessin des boutons.
  for (const button of itemButtons(argon)) (button as { fitName?(): void }).fitName?.();
  // Argon recrée la barre à chaque rendu : la marque dit que celle-ci est rangée.
  bar.dataset.cehFitted = '';
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Un seul calcul, après la rafale de rendus. */
export function scheduleBarFit(delay = 50): void {
  if (typeof document === 'undefined') return;
  clearTimeout(timer);
  timer = setTimeout(() => void fit(), delay);
}

export function watchBar(): void {
  globalThis.window?.addEventListener('resize', () => scheduleBarFit(200));
  watchFonts(scheduleBarFit);
  // La barre latérale glisse : mesurer une fois en place.
  Hooks.on('collapseSidebar', () => scheduleBarFit(600));
}
