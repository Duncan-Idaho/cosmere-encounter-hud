/**
 * Entrer dans une infobulle d'Argon pour la faire défiler. Argon la confie au `TooltipManager` de
 * Foundry, qui la ferme une demi-seconde après le départ de la souris du bouton, même si elle est
 * dans l'infobulle. Quand la souris y entre, on la verrouille (mécanisme de Foundry), puis on la
 * retire à la sortie, au premier clic à côté ou quand Argon la détruit.
 */

/** Délai après la sortie de la souris, pour pardonner un écart. */
export const LEAVE_DELAY = 300;

/** L'infobulle d'Argon affichée, pas encore verrouillée. */
const SHOWN = '#tooltip.ech-tooltip-container.active';

export interface TooltipHoverHost {
  root: Document;
  manager(): {
    element: HTMLElement | null;
    lockTooltip(): HTMLElement;
    dismissLockedTooltip(element: HTMLElement): void;
  };
  Observer: typeof MutationObserver;
}

export function watchTooltipHover({ root, manager, Observer }: TooltipHoverHost): void {
  let kept: HTMLElement | null = null;
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** La souris est sortie bouton enfoncé : décider au relâchement. */
  let dragging = false;

  const release = () => {
    clearTimeout(timer);
    dragging = false;
    observer?.disconnect();
    if (kept) manager().dismissLockedTooltip(kept);
    kept = null;
  };
  const releaseSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(release, LEAVE_DELAY);
  };

  const keep = () => {
    release();
    const tooltip = manager().lockTooltip();
    kept = tooltip;
    tooltip.addEventListener('pointerover', () => {
      clearTimeout(timer);
      dragging = false;
    });
    tooltip.addEventListener('pointerleave', (event) => {
      // Chrome signale aussi une sortie en passant du pseudo-élément au contenu : on y est encore.
      if (kept !== tooltip || tooltip.contains(event.relatedTarget as Node | null)) return;
      if (event.buttons) dragging = true;
      else releaseSoon();
    });
    observer = new Observer(() => {
      if (!tooltip.firstElementChild) release();
    });
    observer.observe(tooltip, { childList: true });
  };

  root.addEventListener(
    'pointerover',
    (event) => {
      if (!(event.target as Element).closest?.(SHOWN)) return;
      // Foundry ramène à l'écran une infobulle trop haute, parfois sur son bouton : la verrouiller
      // empêcherait de cliquer celui-ci.
      const trigger = manager().element?.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (trigger && x >= trigger.left && x <= trigger.right) {
        if (y >= trigger.top && y <= trigger.bottom) return;
      }
      keep();
    },
    true,
  );
  root.addEventListener(
    'pointerdown',
    (event) => {
      if (kept && !kept.contains(event.target as Node)) release();
    },
    true,
  );
  root.addEventListener(
    'pointerup',
    (event) => {
      if (kept && dragging && !kept.contains(event.target as Node)) releaseSoon();
      dragging = false;
    },
    true,
  );
}
