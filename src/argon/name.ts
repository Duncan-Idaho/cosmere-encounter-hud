import { fitName, NAME_BOXES, type Measure } from '../layout/name';
import { argonHud } from './hud';

const TITLE = '.action-element-title, .feature-element-title';
/** Taille de mesure : assez grande pour que l'arrondi ne compte pas. */
const REFERENCE = 100;

let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/** Mesure hors de la page : un bouton se dessine avant d'y être, et un tiroir +N fermé n'est pas à l'écran. */
function measureIn(font: string): Measure {
  return (text) => {
    const key = `${font}|${text}`;
    let width = widths.get(key);
    if (width === undefined) {
      context ??= document.createElement('canvas').getContext('2d');
      if (!context) return 0;
      context.font = font;
      width = context.measureText(text).width / REFERENCE;
      widths.set(key, width);
    }
    return width;
  };
}

interface NamedButton {
  element: HTMLElement;
  item?: { name: string } | null;
}

/** Écrit le nom du bouton à la plus grande taille qui ne coupe aucun mot. Le nom complet reste dans l'infobulle. */
export function fitButtonName({ element, item }: NamedButton, others: Iterable<string>): void {
  const title = element?.querySelector?.<HTMLElement>(TITLE);
  if (!title || !item) return;
  const root = title.isConnected ? title : (argonHud() as { element?: HTMLElement })?.element;
  const family = (root && getComputedStyle(root).fontFamily) || 'sans-serif';
  const kind = element.closest('.cosmere-large')
    ? 'large'
    : title.classList.contains('feature-element-title')
      ? 'drawer'
      : 'small';
  const measure = measureIn(`700 ${REFERENCE}px ${family}`);
  const { text, size } = fitName(item.name, others, NAME_BOXES[kind], measure);
  if (title.textContent !== text) title.textContent = text;
  title.style.fontSize = `${size}px`;
}

/** Les polices arrivent après le premier rendu : les largeurs mesurées avant ne valent plus. */
export function watchFonts(refit: () => void): void {
  globalThis.document?.fonts?.addEventListener('loadingdone', () => {
    widths.clear();
    refit();
  });
}
