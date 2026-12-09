import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineTurnPanel, watchTurn } from '../src/argon/turn-panel';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';

interface Button {
  label: string;
  visible: boolean;
  grayed: boolean;
  tooltip: string;
  _onLeftClick(): Promise<void>;
}

const actor = { id: 'a' };
const game: Record<string, unknown> = {};
const setup = (
  encounter: ReturnType<typeof combat> | null,
  { isGM = false, force = 'gm' }: { isGM?: boolean; force?: string } = {},
) => {
  game.combat = encounter;
  game.user = { isGM };
  game.settings = { get: () => force };
  game.i18n = { localize: (text: string) => text };
};

beforeEach(() => vi.stubGlobal('game', game));
afterEach(() => vi.unstubAllGlobals());

/** Les deux boutons du panneau, posés sur l'acteur « a » (Argon donne `actor` et `token`). */
async function buttons() {
  const Panel = defineTurnPanel(asCoreHud(fakeCoreHud()));
  const panel = new Panel() as unknown as { _getButtons(): Promise<Button[]> };
  const list = await panel._getButtons();
  for (const button of list) Object.assign(button, { actor, token: null });
  const [turn, speed] = list as [Button, Button];
  return { turn, speed };
}

const key = (name: string) => `cosmere-encounter-hud.turn.${name}`;

describe('panneau de tour', () => {
  it('ne montre rien hors combat', async () => {
    setup(null);

    const { turn, speed } = await buttons();

    expect([turn.visible, speed.visible]).toEqual([false, false]);
  });

  it('commence le tour : activé, puis tour courant', async () => {
    const me = combatant({ actorId: 'a' });
    const encounter = combat([me]);
    setup(encounter);
    const { turn } = await buttons();
    expect([turn.visible, turn.grayed, turn.label]).toEqual([true, false, key('start')]);

    await turn._onLeftClick();

    expect(me.markActivated).toHaveBeenCalledOnce();
    expect(encounter.setCurrentTurnFromCombatant).toHaveBeenCalledWith(me);
  });

  it('reste visible mais grisé, sans effet pour un joueur, quand ce n’est pas son tour', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow' });
    const first = combatant({ actorId: 'b', type: 'adversary', turnSpeed: 'fast' });
    const encounter = combat([me, first]);
    setup(encounter);
    const { turn } = await buttons();

    await turn._onLeftClick();

    expect([turn.visible, turn.grayed]).toEqual([true, true]);
    expect(me.markActivated).not.toHaveBeenCalled();
  });

  it('laisse le MJ arracher le tour, sauf réglage « personne »', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow' });
    const first = combatant({ actorId: 'b', type: 'adversary', turnSpeed: 'fast' });
    const encounter = combat([me, first]);
    setup(encounter, { isGM: true });
    const { turn } = await buttons();
    expect(turn.grayed).toBe(true);

    await turn._onLeftClick();
    expect(encounter.setCurrentTurnFromCombatant).toHaveBeenCalledWith(me);

    setup(encounter, { isGM: true, force: 'none' });
    me.markActivated.mockClear();
    await turn._onLeftClick();
    expect(me.markActivated).not.toHaveBeenCalled();
  });

  it('ne commence pas si la situation a changé depuis l’affichage', async () => {
    const me = combatant({ actorId: 'a' });
    const encounter = combat([me]);
    setup(encounter);
    const { turn } = await buttons();
    me.activated = true;

    await turn._onLeftClick();

    expect(me.markActivated).not.toHaveBeenCalled();
    expect(encounter.setCurrentTurnFromCombatant).not.toHaveBeenCalled();
  });

  it('ne commence qu’une fois sur un double clic', async () => {
    const me = combatant({ actorId: 'a' });
    setup(combat([me]));
    const { turn } = await buttons();

    await Promise.all([turn._onLeftClick(), turn._onLeftClick()]);

    expect(me.markActivated).toHaveBeenCalledOnce();
  });

  it('finit le tour, puis reste en place grisé : « tour terminé »', async () => {
    const me = combatant({ actorId: 'a', activated: true });
    const mine = combat([me], { turn: 0 });
    setup(mine);
    const { turn } = await buttons();
    expect([turn.label, turn.grayed]).toEqual([key('end'), false]);

    await turn._onLeftClick();
    expect(mine.nextTurn).toHaveBeenCalledOnce();

    const over = combat([me]);
    setup(over);
    await turn._onLeftClick();
    expect(over.nextTurn).not.toHaveBeenCalled();
    expect([turn.visible, turn.label, turn.grayed]).toEqual([true, key('done'), true]);
  });

  it('reprend un tour joué quand « forcer » le permet, sinon reste inerte', async () => {
    const me = combatant({ actorId: 'a', activated: true });
    const over = combat([me]);
    setup(over, { isGM: true, force: 'gm' });
    const { turn } = await buttons();

    await turn._onLeftClick();
    expect(over.setCurrentTurnFromCombatant).toHaveBeenCalledWith(me);

    const none = combat([me]);
    setup(none, { isGM: true, force: 'none' });
    await turn._onLeftClick();
    expect(none.setCurrentTurnFromCombatant).not.toHaveBeenCalled();
  });

  it('montre le mode actuel, l’infobulle annonce le changement', async () => {
    const me = combatant({ actorId: 'a' });
    setup(combat([me]));
    const { speed } = await buttons();
    expect([speed.label, speed.tooltip, speed.grayed]).toEqual([key('slow'), key('toFast'), false]);

    await speed._onLeftClick();

    expect(me.toggleTurnSpeed).toHaveBeenCalledOnce();
    me.turnSpeed = 'fast';
    expect([speed.label, speed.tooltip]).toEqual([key('fast'), key('toSlow')]);
  });

  it('grise la vitesse quand la phase visée est close, et la force selon les droits', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow' });
    const npc = combatant({ actorId: 'b', type: 'adversary', turnSpeed: 'fast', activated: true });
    const encounter = combat([me, npc]);
    setup(encounter);
    const { speed } = await buttons();

    await speed._onLeftClick();
    expect([speed.visible, speed.grayed]).toEqual([true, true]);
    expect(me.toggleTurnSpeed).not.toHaveBeenCalled();

    setup(encounter, { isGM: true });
    await speed._onLeftClick();
    expect(me.toggleTurnSpeed).toHaveBeenCalledOnce();
  });

  it('nomme le tour d’un boss par sa vitesse, sans changement de vitesse', async () => {
    const boss = { actorId: 'a', type: 'adversary' as const, isBoss: true };
    const fast = combatant({ ...boss, turnSpeed: 'fast' });
    const slow = combatant({ ...boss, turnSpeed: 'slow' });
    setup(combat([slow, fast]));
    const { turn, speed } = await buttons();

    expect([turn.label, speed.visible]).toEqual([key('startFast'), false]);
    fast.activated = true;
    expect(turn.label).toBe(key('startSlow'));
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
