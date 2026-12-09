import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchUndoKey } from '../src/movement/undo-key';

type Listener = (event: never) => void;

let listener: Listener;
const undo = vi.fn(() => true);
let layer: { _onUndoKey: typeof undo } | null;

const press = (init: Record<string, unknown>) => {
  const event = {
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    target: {},
    ...init,
  };
  const preventDefault = vi.fn();
  (listener as (event: unknown) => void)({ ...event, preventDefault });
  return preventDefault;
};

beforeEach(() => {
  undo.mockClear();
  layer = { _onUndoKey: undo };
  vi.stubGlobal('canvas', {
    get ready() {
      return true;
    },
    get activeLayer() {
      return layer;
    },
  });
  watchUndoKey({
    target: { addEventListener: (_: string, fn: Listener) => (listener = fn) },
    isLayer: (value: unknown): value is { _onUndoKey(event: unknown): unknown } =>
      value !== null && value === layer,
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('Ctrl+Z hors clavier QWERTY', () => {
  it('annule quand la lettre Z est ailleurs que sur la touche KeyZ (AZERTY)', () => {
    const prevent = press({ key: 'z', code: 'KeyW' });
    expect(undo).toHaveBeenCalledTimes(1);
    expect(prevent).toHaveBeenCalled();
  });

  it('laisse Foundry traiter la touche KeyZ, sans doublon', () => {
    press({ key: 'z', code: 'KeyZ' });
    expect(undo).not.toHaveBeenCalled();
  });

  it('ignore Maj, Alt, et les autres lettres', () => {
    press({ key: 'Z', code: 'KeyW', shiftKey: true });
    press({ key: 'z', code: 'KeyW', altKey: true });
    press({ key: 'w', code: 'KeyW' });
    press({ key: 'z', code: 'KeyW', ctrlKey: false });
    expect(undo).not.toHaveBeenCalled();
  });

  it('ignore la saisie dans un champ de texte', () => {
    press({ key: 'z', code: 'KeyW', target: { isContentEditable: true } });
    press({ key: 'z', code: 'KeyW', target: { tagName: 'INPUT' } });
    press({ key: 'z', code: 'KeyW', target: { tagName: 'TEXTAREA' } });
    expect(undo).not.toHaveBeenCalled();
  });

  it('ne fait rien sans couche interactive active', () => {
    layer = null;
    press({ key: 'z', code: 'KeyW' });
    expect(undo).not.toHaveBeenCalled();
  });
});
