import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineTurnPanel, watchTurn } from '../src/argon/turn-panel';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';

interface Button {
  label: string;
  visible: boolean;
  _onLeftClick(): Promise<void>;
}

const actor = { id: 'a' };
const game: { combat: ReturnType<typeof combat> | null } = { combat: null };

beforeEach(() => vi.stubGlobal('game', game));
afterEach(() => vi.unstubAllGlobals());

/** Les trois boutons du panneau, posés sur l'acteur « a » (Argon donne `actor` et `token`). */
async function buttons() {
  const Panel = defineTurnPanel(asCoreHud(fakeCoreHud()));
  const panel = new Panel() as unknown as { _getButtons(): Promise<Button[]> };
  const list = await panel._getButtons();
  for (const button of list) Object.assign(button, { actor, token: null });
  const [start, end, speed] = list as [Button, Button, Button];
  return { start, end, speed };
}

const key = (name: string) => `cosmere-encounter-hud.turn.${name}`;

describe('panneau de tour', () => {
  it('ne montre rien hors combat', async () => {
    game.combat = null;

    const { start, end, speed } = await buttons();

    expect([start.visible, end.visible, speed.visible]).toEqual([false, false, false]);
  });

  it('commence le tour : activé, puis tour courant', async () => {
    const me = combatant({ actorId: 'a' });
    const encounter = (game.combat = combat([me]));
    const { start, end } = await buttons();
    expect([start.visible, end.visible, start.label]).toEqual([true, false, key('start')]);

    await start._onLeftClick();

    expect(me.markActivated).toHaveBeenCalledOnce();
    expect(encounter.setCurrentTurnFromCombatant).toHaveBeenCalledWith(me);
  });

  it('ne commence pas si la situation a changé depuis l’affichage', async () => {
    const me = combatant({ actorId: 'a' });
    const encounter = (game.combat = combat([me]));
    const { start } = await buttons();
    me.activated = true;

    await start._onLeftClick();

    expect(me.markActivated).not.toHaveBeenCalled();
    expect(encounter.setCurrentTurnFromCombatant).not.toHaveBeenCalled();
  });

  it('ne commence qu’une fois sur un double clic', async () => {
    const me = combatant({ actorId: 'a' });
    game.combat = combat([me]);
    const { start } = await buttons();

    await Promise.all([start._onLeftClick(), start._onLeftClick()]);

    expect(me.markActivated).toHaveBeenCalledOnce();
  });

  it('finit le tour par nextTurn, seulement pendant le sien', async () => {
    const me = combatant({ actorId: 'a', activated: true });
    const mine = (game.combat = combat([me], { turn: 0 }));
    const { end, speed } = await buttons();
    expect([end.visible, speed.visible, end.label]).toEqual([true, false, key('end')]);

    await end._onLeftClick();
    expect(mine.nextTurn).toHaveBeenCalledOnce();

    const nobody = (game.combat = combat([me]));
    await end._onLeftClick();
    expect(nobody.nextTurn).not.toHaveBeenCalled();
  });

  it('change la vitesse et annonce celle qu’on obtiendra', async () => {
    const me = combatant({ actorId: 'a' });
    game.combat = combat([me]);
    const { speed } = await buttons();
    expect(speed.label).toBe(key('toFast'));

    await speed._onLeftClick();

    expect(me.toggleTurnSpeed).toHaveBeenCalledOnce();
    me.turnSpeed = 'fast';
    expect(speed.label).toBe(key('toSlow'));
  });

  it('nomme le tour d’un boss par sa vitesse', async () => {
    const boss = { actorId: 'a', type: 'adversary' as const, isBoss: true };
    const fast = combatant({ ...boss, turnSpeed: 'fast' });
    const slow = combatant({ ...boss, turnSpeed: 'slow' });
    game.combat = combat([slow, fast]);
    const { start, end, speed } = await buttons();

    expect([start.label, end.label, speed.visible]).toEqual([
      key('startFast'),
      key('endFast'),
      false,
    ]);
    fast.activated = true;
    expect([start.label, end.label]).toEqual([key('startSlow'), key('endSlow')]);
  });
});

describe('rafraîchissement (F5)', () => {
  it('groupe en un seul redessin les changements rapprochés', async () => {
    vi.useFakeTimers();
    const hooks = new Map<string, () => void>();
    vi.stubGlobal('Hooks', {
      on: (name: string, callback: () => void) => hooks.set(name, callback),
    });
    const Panel = defineTurnPanel(asCoreHud(fakeCoreHud()));
    const panel = new Panel();
    const refresh = vi.spyOn(panel, 'refresh').mockResolvedValue();
    vi.stubGlobal('ui', { ARGON: { components: { main: [{}, panel] } } });

    watchTurn(Panel);
    hooks.get('updateCombatant')!();
    hooks.get('updateCombat')!();
    await vi.advanceTimersByTimeAsync(100);
    expect(refresh).toHaveBeenCalledOnce();

    hooks.get('updateCombatant')!();
    await vi.advanceTimersByTimeAsync(100);
    expect(refresh).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});
