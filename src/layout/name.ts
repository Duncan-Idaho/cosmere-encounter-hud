/**
 * Le nom écrit sur un bouton (#173), sans DOM : la plus grande taille qui l'écrit en entier sans couper un mot.
 * Tailles en pixels du HUD, avant l'échelle d'Argon.
 */

/** Largeur de `text` à la taille 1, dans la police du bouton. */
export type Measure = (text: string) => number;

export interface NameBox {
  width: number;
  /** Hauteur que le nom peut prendre sur l'image. */
  height: number;
  /** Tailles du texte : `good` se lit bien ; en dessous de `min`, il ne se lit plus à l'écran. */
  max: number;
  good: number;
  min: number;
}

export interface FittedName {
  text: string;
  size: number;
}

export const LINE_HEIGHT = 1.15;

/** Petit bouton de la barre, grand bouton (250 px), bouton du tiroir +N (150 px). */
export const NAME_BOXES = {
  small: { width: 94, height: 56, max: 18, good: 14, min: 12 },
  large: { width: 236, height: 84, max: 24, good: 14, min: 12 },
  drawer: { width: 130, height: 84, max: 18, good: 14, min: 12 },
} satisfies Record<string, NameBox>;

/** Les morceaux insécables d'un nom : le navigateur passe à la ligne aux espaces, après un trait d'union ou une barre. */
const pieces = (word: string) => word.match(/[^-/]*[-/]+|[^-/]+/g) ?? [];

/** Le nombre de lignes d'un nom, rempli mot à mot comme le fait le navigateur ; `Infinity` si un mot dépasse. */
export function lineCount(name: string, width: number, measure: Measure): number {
  let lines = 0;
  let line = '';
  for (const word of name.split(/\s+/).filter(Boolean)) {
    pieces(word).forEach((piece, index) => {
      if (measure(piece) > width) lines = Infinity;
      const longer = line + (line && !index ? ' ' : '') + piece;
      if (line && measure(longer) <= width) line = longer;
      else {
        lines += 1;
        line = piece;
      }
    });
  }
  return lines;
}

/**
 * Le nom sans son début commun (« Pouvoir: Effet » → « Effet »). `null` s'il n'en a pas, ou si une autre action
 * pourrait alors se lire de la même façon.
 */
export function withoutPrefix(name: string, others: Iterable<string>): string | null {
  const tail = (text: string) => /^[^:]+:\s+(\S.*)$/.exec(text.trim())?.[1] ?? null;
  const short = tail(name);
  if (!short) return null;
  const read = short.toLowerCase();
  for (const other of others) {
    if (other.trim() === name.trim()) continue;
    if ([other.trim(), tail(other)].some((text) => text?.toLowerCase() === read)) return null;
  }
  return short;
}

/**
 * Le nom entier s'il se lit bien, sinon sans son début commun s'il se lit alors mieux, sinon entier en plus petit.
 */
export function fitName(
  name: string,
  others: Iterable<string>,
  box: NameBox,
  measure: Measure,
): FittedName {
  /** La plus grande taille qui tient, 0 si aucune. */
  const largest = (text: string) => {
    for (let size = box.max; size >= box.min; size -= 0.5) {
      const height = lineCount(text, box.width / size, measure) * size * LINE_HEIGHT;
      if (height <= box.height) return size;
    }
    return 0;
  };
  const size = largest(name);
  if (size >= box.good) return { text: name, size };
  const short = withoutPrefix(name, others);
  const shortSize = short ? largest(short) : 0;
  if (short && shortSize > size) return { text: short, size: shortSize };
  if (size) return { text: name, size };
  // Un seul mot plus large que le bouton : le réduire encore vaut mieux que le couper.
  const widest = Math.max(1, ...name.split(/\s+/).flatMap(pieces).map(measure));
  return { text: name, size: Math.min(box.min, Math.floor((box.width / widest) * 10) / 10) };
}
