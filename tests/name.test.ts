import { describe, expect, it } from 'vitest';
import { fitName, LINE_HEIGHT, lineCount, NAME_BOXES, withoutPrefix } from '../src/layout/name';

/** Toutes les lettres ont la même largeur : 0,55 fois la taille. */
const measure = (text: string) => text.length * 0.55;
const box = NAME_BOXES.small;

describe('lignes d’un nom', () => {
  it('remplit les lignes mot à mot', () => {
    expect(lineCount('Use A Skill', 6, measure)).toBe(2);
    expect(lineCount('Use A Skill', 7, measure)).toBe(1);
  });

  it('ne coupe jamais un mot, sauf après un trait d’union ou une barre', () => {
    expect(lineCount('Investiture', 5, measure)).toBe(Infinity);
    expect(lineCount('Rouge/Orange', 4, measure)).toBe(2);
    expect(lineCount('Porte-Lance', 4, measure)).toBe(2);
  });
});

describe('nom sans son début commun', () => {
  it('retire ce qui précède le deux-points', () => {
    expect(withoutPrefix('Force: Pousser', ['Force: Tirer', 'Force'])).toBe('Pousser');
    expect(withoutPrefix('Pousser', [])).toBeNull();
  });

  it('garde le nom entier si une autre action se lirait pareil', () => {
    expect(withoutPrefix('Force: Pousser', ['Vent: pousser'])).toBeNull();
    expect(withoutPrefix('Force: Pousser', ['Pousser'])).toBeNull();
  });
});

describe('taille du nom', () => {
  it('laisse un nom court à la taille normale', () => {
    expect(fitName('Move', [], box, measure)).toEqual({ text: 'Move', size: box.max });
  });

  it('réduit un nom trop long, sans descendre sous la taille lisible', () => {
    const { text, size } = fitName('Gain Disadvantage', [], box, measure);
    expect(text).toBe('Gain Disadvantage');
    expect(size).toBeLessThan(box.max);
    expect(size).toBeGreaterThanOrEqual(box.min);
    expect(measure('Disadvantage') * size).toBeLessThanOrEqual(box.width);
  });

  it('retire le début commun quand réduire ne suffit plus', () => {
    const name = 'Manipulation: Transporter Quelqu’un Immédiatement Ailleurs';
    const { text, size } = fitName(name, ['Manipulation'], box, measure);
    expect(text).toBe('Transporter Quelqu’un Immédiatement Ailleurs');
    expect(lineCount(text, box.width / size, measure) * size * LINE_HEIGHT).toBeLessThanOrEqual(
      box.height,
    );
    // Ambigu : le nom entier, sur plus de lignes.
    const twin = 'Autre: Transporter Quelqu’un Immédiatement Ailleurs';
    expect(fitName(name, [twin], box, measure)).toEqual({ text: name, size: box.min });
  });

  it('réduit encore un mot plus large que le bouton, plutôt que de le couper', () => {
    const word = 'Anticonstitutionnellement';
    const { text, size } = fitName(word, [], box, measure);
    expect(text).toBe(word);
    expect(measure(word) * size).toBeLessThanOrEqual(box.width);
  });
});
