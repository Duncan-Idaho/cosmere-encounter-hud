import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineTurnPanel, watchTurn } from '../src/argon/turn-panel';
import { asCoreHud, fakeCoreHud } from './fake-argon';
import { combat, combatant } from './fake-combat';
import { fakeCes, modulesWith, STATUS_EFFECTS } from './fake-ces';

interface Button {
  label: string;
  visible: boolean;
  grayed: boolean;
  tooltip: string;
  icon: string;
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
  game.i18n = { localize: (text: string) => text, format: (text: string) => text };
};

beforeEach(() => {
  game.modules = modulesWith(fakeCes());
  vi.stubGlobal('game', game);
  vi.stubGlobal('CONFIG', { statusEffects: STATUS_EFFECTS });
});
afterEach(() => vi.unstubAllGlobals());

/** Les boutons du panneau, posés sur l'acteur « a » (Argon donne `actor` et `token`). */
async function buttons() {
  const Panel = defineTurnPanel(asCoreHud(fakeCoreHud()));
  const panel = new Panel() as unknown as { _getButtons(): Promise<Button[]> };
  const list = await panel._getButtons();
  for (const button of list) Object.assign(button, { actor, token: null });
  const [turn, speed, fast, slow] = list as [Button, Button, Button, Button];
  return { turn, speed, fast, slow };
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

  it('n’a pour un personnage ni bouton rapide ni bouton lent de boss', async () => {
    setup(combat([combatant({ actorId: 'a' })]));

    const { turn, speed, fast, slow } = await buttons();

    expect([turn.visible, speed.visible, fast.visible, slow.visible]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  const boss = { actorId: 'a', type: 'adversary' as const, isBoss: true };

  it('montre pour un boss un bouton par tour, aux icônes distinctes, sans vitesse', async () => {
    const quick = combatant({ ...boss, turnSpeed: 'fast' });
    const late = combatant({ ...boss, turnSpeed: 'slow' });
    setup(combat([late, quick]));

    const { turn, speed, fast, slow } = await buttons();

    expect([turn.visible, speed.visible, fast.visible, slow.visible]).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(fast.icon).not.toBe(slow.icon);
    expect([fast.label, fast.grayed]).toEqual([key('startFast'), false]);
    expect([slow.label, slow.grayed]).toEqual([key('startSlow'), true]);
  });

  it('suit l’état de chaque entrée du boss', async () => {
    const quick = combatant({ ...boss, turnSpeed: 'fast', activated: true });
    const late = combatant({ ...boss, turnSpeed: 'slow' });
    const encounter = combat([quick, late], { turn: 0 });
    setup(encounter);
    const { fast, slow } = await buttons();
    expect([fast.label, slow.label]).toEqual([key('endFast'), key('startSlow')]);

    await fast._onLeftClick();
    expect(encounter.nextTurn).toHaveBeenCalledOnce();

    setup(combat([quick, late]));
    expect([fast.label, fast.grayed]).toEqual([key('doneFast'), true]);
    expect([slow.label, slow.grayed]).toEqual([key('startSlow'), false]);
    late.activated = true;
    expect(slow.label).toBe(key('doneSlow'));
  });

  it('laisse le MJ forcer l’un ou l’autre tour du boss', async () => {
    const quick = combatant({ ...boss, turnSpeed: 'fast', activated: true });
    const late = combatant({ ...boss, turnSpeed: 'slow' });
    const hero = combatant({ actorId: 'b', turnSpeed: 'fast' });
    const encounter = combat([quick, late, hero]);
    setup(encounter, { isGM: true });
    const { fast, slow } = await buttons();
    expect(slow.grayed).toBe(true);

    await slow._onLeftClick();
    expect(encounter.setCurrentTurnFromCombatant).toHaveBeenLastCalledWith(late);
    await fast._onLeftClick();
    expect(encounter.setCurrentTurnFromCombatant).toHaveBeenLastCalledWith(quick);

    setup(encounter, { isGM: true, force: 'none' });
    encounter.setCurrentTurnFromCombatant.mockClear();
    await slow._onLeftClick();
    await fast._onLeftClick();
    expect(encounter.setCurrentTurnFromCombatant).not.toHaveBeenCalled();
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

describe('tour rapide interdit (Surprised, Unconscious)', () => {
  const settings = (usability?: string) => {
    game.modules = modulesWith(fakeCes(), () => ({ active: usability !== undefined }));
    game.settings = {
      settings: new Map([['cosmere-advanced-encounters.checkActionUsability', {}]]),
      get: (scope: string) => (scope === 'cosmere-advanced-encounters' ? usability : 'gm'),
    };
  };
  const notify = vi.fn();
  beforeEach(() => {
    vi.stubGlobal('ui', { notifications: { warn: notify } });
    notify.mockClear();
  });

  for (const status of ['surprised', 'unconscious']) {
    it(`grise le passage en rapide sous ${status}, avec le nom de l'état`, async () => {
      const me = combatant({ actorId: 'a', turnSpeed: 'slow', statuses: [status] });
      setup(combat([me]));
      settings('warn');
      const { speed } = await buttons();
      expect(speed.grayed).toBe(true);
      expect(speed.tooltip).toBe(key('barred'));
    });
  }

  it('revient à la normale sans l’état', async () => {
    setup(combat([combatant({ actorId: 'a', turnSpeed: 'slow' })]));
    settings('block');
    const { speed } = await buttons();
    expect([speed.grayed, speed.tooltip]).toEqual([false, key('toFast')]);
  });

  it('réglage bloquant : clic refusé', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow', statuses: ['surprised'] });
    setup(combat([me]));
    settings('block');
    const { speed } = await buttons();
    await speed._onLeftClick();
    expect(me.toggleTurnSpeed).not.toHaveBeenCalled();
  });

  it('réglage permissif : clic possible, avec avertissement', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow', statuses: ['unconscious'] });
    setup(combat([me]), { isGM: true });
    settings('warn');
    const { speed } = await buttons();
    await speed._onLeftClick();
    expect(me.toggleTurnSpeed).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledOnce();
  });

  it('réglage permissif : un joueur sans droit de forcer n’agit pas', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow', statuses: ['surprised'] });
    setup(combat([me]));
    settings('warn');
    const { speed } = await buttons();
    await speed._onLeftClick();
    expect(me.toggleTurnSpeed).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('sans Advanced Encounters : grisé, jamais bloqué ni averti', async () => {
    const me = combatant({ actorId: 'a', turnSpeed: 'slow', statuses: ['surprised'] });
    setup(combat([me]), { isGM: true });
    game.modules = modulesWith(fakeCes());
    const { speed } = await buttons();
    await speed._onLeftClick();
    expect(speed.grayed).toBe(true);
    expect(me.toggleTurnSpeed).toHaveBeenCalledOnce();
    expect(notify).not.toHaveBeenCalled();
  });
});
