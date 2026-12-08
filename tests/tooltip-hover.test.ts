import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEAVE_DELAY, watchTooltipHover } from '../src/argon/tooltip-hover';

type Listener = (event: object) => void;

/** Juste ce que la surveillance emploie d'un élément ou du document. */
class FakeNode {
  readonly listeners = new Map<string, Listener[]>();
  readonly children = new Set<unknown>();
  firstElementChild: object | null = {};

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  fire(type: string, event: object = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  contains(node: unknown) {
    return node === this || this.children.has(node);
  }
}

function setup() {
  const root = new FakeNode();
  const clones: FakeNode[] = [];
  const mutations: (() => void)[] = [];
  const manager = {
    element: { getBoundingClientRect: () => ({ left: 0, right: 10, top: 90, bottom: 100 }) },
    lockTooltip: vi.fn(() => {
      const clone = new FakeNode();
      clones.push(clone);
      return clone;
    }),
    dismissLockedTooltip: vi.fn(),
  };
  class Observer {
    constructor(callback: () => void) {
      mutations.push(callback);
    }
    observe() {}
    disconnect() {}
  }
  watchTooltipHover({ root, manager: () => manager, Observer } as never);

  /** La souris entre sur un nœud ; `inTooltip` : dans l'infobulle d'Argon affichée. */
  const over = (inTooltip: boolean, clientX = 5, clientY = 50) =>
    root.fire('pointerover', {
      target: { closest: () => (inTooltip ? {} : null) },
      clientX,
      clientY,
    });
  return { root, manager, clones, mutations, over };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('infobulle où l’on peut entrer', () => {
  it('garde l’infobulle quand la souris y entre', () => {
    const { manager, over } = setup();

    over(false);
    expect(manager.lockTooltip).not.toHaveBeenCalled();
    over(true);
    expect(manager.lockTooltip).toHaveBeenCalledOnce();
    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();
  });

  it('ne garde pas une infobulle posée par-dessus son bouton', () => {
    const { manager, over } = setup();

    over(true, 5, 95);

    expect(manager.lockTooltip).not.toHaveBeenCalled();
  });

  it('la retire peu après la sortie de la souris, sauf retour', () => {
    const { manager, clones, over } = setup();
    over(true);
    const clone = clones[0]!;

    clone.fire('pointerleave', { buttons: 0 });
    vi.advanceTimersByTime(LEAVE_DELAY - 1);
    clone.fire('pointerover');
    vi.advanceTimersByTime(LEAVE_DELAY);
    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();

    clone.fire('pointerleave', { buttons: 0 });
    vi.advanceTimersByTime(LEAVE_DELAY);
    expect(manager.dismissLockedTooltip).toHaveBeenCalledExactlyOnceWith(clone);
  });

  it('ignore une « sortie » vers son propre contenu', () => {
    const { manager, clones, over } = setup();
    over(true);
    const clone = clones[0]!;

    clone.fire('pointerleave', { buttons: 0, relatedTarget: clone });
    vi.advanceTimersByTime(LEAVE_DELAY);

    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();
  });

  it('attend la fin d’un glissement de la barre de défilement', () => {
    const { root, manager, clones, over } = setup();
    over(true);
    const clone = clones[0]!;

    clone.fire('pointerleave', { buttons: 1 });
    vi.advanceTimersByTime(LEAVE_DELAY);
    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();

    root.fire('pointerup', { target: {} });
    vi.advanceTimersByTime(LEAVE_DELAY);
    expect(manager.dismissLockedTooltip).toHaveBeenCalledWith(clone);
  });

  it('la retire au premier clic à côté, pas au clic dedans', () => {
    const { root, manager, clones, over } = setup();
    over(true);
    const clone = clones[0]!;
    const inside = {};
    clone.children.add(inside);

    root.fire('pointerdown', { target: inside });
    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();
    root.fire('pointerdown', { target: {} });
    expect(manager.dismissLockedTooltip).toHaveBeenCalledWith(clone);
  });

  it('la retire quand Argon en détruit le contenu', () => {
    const { manager, clones, mutations, over } = setup();
    over(true);
    const clone = clones[0]!;

    mutations[0]!();
    expect(manager.dismissLockedTooltip).not.toHaveBeenCalled();
    clone.firstElementChild = null;
    mutations[0]!();
    expect(manager.dismissLockedTooltip).toHaveBeenCalledWith(clone);
  });

  it('n’en garde qu’une à la fois', () => {
    const { manager, clones, over } = setup();

    over(true);
    over(true);

    expect(clones).toHaveLength(2);
    expect(manager.dismissLockedTooltip).toHaveBeenCalledExactlyOnceWith(clones[0]);
  });
});
