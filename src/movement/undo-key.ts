/**
 * Ctrl+Z sur un clavier qui n'est pas QWERTY (AZERTY…). Foundry associe ses raccourcis au code
 * physique de la touche (`event.code`) : son annulation n'écoute que `KeyZ`, qui sur un AZERTY
 * porte la lettre W. La lettre Z (code `KeyW`) n'annule donc rien. On relaie ici cette frappe vers
 * la couche active, comme le fait l'action `core.undo` de Foundry (`client-keybindings.mjs`).
 */
interface UndoLayer {
  _onUndoKey(event: unknown): unknown;
}

interface KeyEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: unknown;
  preventDefault(): void;
}

export interface UndoKeyOptions {
  target?: { addEventListener(type: 'keydown', listener: (event: KeyEvent) => void): void };
  isLayer?: (value: unknown) => value is UndoLayer;
}

function isTyping(target: unknown): boolean {
  const element = target as { tagName?: string; isContentEditable?: boolean } | null;
  return (
    !!element &&
    (!!element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName ?? ''))
  );
}

export function watchUndoKey({
  target = document,
  isLayer = (value): value is UndoLayer => value instanceof foundry.canvas.layers.InteractionLayer,
}: UndoKeyOptions = {}): void {
  target.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() !== 'z' || event.code === 'KeyZ') return;
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    if (isTyping(event.target) || !canvas?.ready) return;
    const layer: unknown = canvas.activeLayer;
    if (!isLayer(layer)) return;
    if (layer._onUndoKey(event)) event.preventDefault();
  });
}
