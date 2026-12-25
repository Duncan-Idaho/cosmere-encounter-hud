import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  actionButtonState,
  actorCombatants,
  canStartTurn,
  canToggleSpeed,
  phaseOf,
  pipRows,
  speedButtonState,
  turnButtonState,
  turnEntry,
} from '../src/combat/turn';
import { combat, combatant } from './fake-combat';
import { fakeCes, modulesWith, STATUS_EFFECTS } from './fake-ces';

const pcFast = () => combatant({ type: 'character', turnSpeed: 'fast' });
const npcFast = () => combatant({ type: 'adversary', turnSpeed: 'fast' });
const pcSlow = () => combatant({ type: 'character', turnSpeed: 'slow' });
const npcSlow = () => combatant({ type: 'adversary', turnSpeed: 'slow' });
const onePerPhase = () => [pcFast(), npcFast(), pcSlow(), npcSlow()];

beforeEach(() => {
  vi.stubGlobal('game', { modules: modulesWith(fakeCes()), i18n: { localize: (k: string) => k } });
  vi.stubGlobal('CONFIG', { statusEffects: STATUS_EFFECTS });
});

describe('ordre des phases', () => {
  it('range PJ rapides, PNJ rapides, PJ lents, PNJ lents', () => {
    expect(onePerPhase().map(phaseOf)).toEqual([0, 1, 2, 3]);
  });

  it('ignore un combattant sans acteur du système', () => {
    expect(phaseOf(combatant({ type: null }))).toBeNull();
  });

  it.each([
    [0, [true, false, false, false]],
    [1, [true, true, false, false]],
    [2, [true, true, true, false]],
    [3, [true, true, true, true]],
  ])('après %i phase(s) jouée(s), les suivantes attendent leur tour', (done, expected) => {
    const all = onePerPhase();
    all.slice(0, done).forEach((c) => (c.activated = true));
    const encounter = combat(all);

    // Une entrée jouée ne se recommence pas : on regarde un nouveau venu de chaque phase.
    expect(onePerPhase().map((c) => canStartTurn(encounter, c))).toEqual(expected);
  });

  it('laisse choisir librement à l’intérieur d’une phase', () => {
    const [first, second] = [pcSlow(), pcSlow()];
    const encounter = combat([first, second]);

    expect(canStartTurn(encounter, first)).toBe(true);
    expect(canStartTurn(encounter, second)).toBe(true);
  });

  it.each([{ isDefeated: true }, { hidden: true }])('n’attend pas un combattant %o', (state) => {
    const encounter = combat([combatant({ type: 'adversary', turnSpeed: 'fast', ...state })]);

    expect(canStartTurn(encounter, pcSlow())).toBe(true);
  });
});

describe('commencer le tour', () => {
  it('demande un combat démarré où personne n’agit', () => {
    const me = pcFast();

    expect(canStartTurn(combat([me]), me)).toBe(true);
    expect(canStartTurn(combat([me], { started: false }), me)).toBe(false);
    expect(canStartTurn(combat([me, npcFast()], { turn: 1 }), me)).toBe(false);
    expect(canStartTurn(combat([me], { turn: 0 }), me)).toBe(false);
  });

  it('est refusé une fois activé', () => {
    const activated = combatant({ activated: true });

    expect(canStartTurn(combat([activated]), activated)).toBe(false);
  });
});

const rights = (isGM: boolean, force: 'none' | 'gm' | 'all' = 'gm') => ({ isGM, force });

describe('bouton de tour', () => {
  it('suit commencer, finir, tour terminé', () => {
    const me = pcSlow();

    expect(turnButtonState(combat([me]), me, rights(false))).toEqual({
      phase: 'start',
      grayed: false,
      usable: true,
    });
    me.activated = true;
    expect(turnButtonState(combat([me], { turn: 0 }), me, rights(false))).toEqual({
      phase: 'end',
      grayed: false,
      usable: true,
    });
    expect(turnButtonState(combat([me]), me, rights(true))).toEqual({
      phase: 'done',
      grayed: true,
      usable: true,
    });
    expect(turnButtonState(combat([me]), me, rights(false)).usable).toBe(false);
  });

  it('grise commencer tant que les phases précédentes n’ont pas joué', () => {
    const slow = pcSlow();
    const fastNpc = npcFast();
    const encounter = combat([slow, fastNpc]);

    expect(turnButtonState(encounter, slow, rights(false))).toMatchObject({
      grayed: true,
      usable: false,
    });
    fastNpc.activated = true;
    expect(turnButtonState(encounter, slow, rights(false))).toMatchObject({
      grayed: false,
      usable: true,
    });
  });

  it('grise commencer quand quelqu’un d’autre joue ; le MJ peut arracher le tour', () => {
    const me = pcSlow();
    const other = npcSlow();
    other.activated = true;
    const encounter = combat([me, other], { turn: 1 });

    expect(turnButtonState(encounter, me, rights(false))).toMatchObject({ grayed: true });
    expect(turnButtonState(encounter, me, rights(false)).usable).toBe(false);
    expect(turnButtonState(encounter, me, rights(true))).toMatchObject({
      phase: 'start',
      grayed: true,
      usable: true,
    });
    expect(turnButtonState(encounter, me, rights(true, 'none')).usable).toBe(false);
    expect(turnButtonState(encounter, me, rights(false, 'all')).usable).toBe(true);
  });

  it('ne force pas hors combat démarré, ni sur le combattant d’un autre joueur', () => {
    const me = pcSlow();
    expect(turnButtonState(combat([me], { started: false }), me, rights(true)).usable).toBe(false);
    const stranger = combatant({ isOwner: false });
    expect(turnButtonState(combat([stranger]), stranger, rights(false, 'all')).usable).toBe(false);
    expect(turnButtonState(combat([stranger]), stranger, rights(true)).usable).toBe(true);
  });

  it('finir vaut pour le combattant courant que l’on possède', () => {
    const me = pcSlow();
    const stranger = combatant({ isOwner: false });
    expect(turnButtonState(combat([me, stranger], { turn: 0 }), me, rights(false)).phase).toBe(
      'end',
    );
    expect(turnButtonState(combat([stranger], { turn: 0 }), stranger, rights(false)).usable).toBe(
      false,
    );
  });
});

describe('vitesse', () => {
  const playedIn = (...others: ReturnType<typeof pcFast>[]) =>
    others.map((c) => ((c.activated = true), c));

  // [combattant, vers, phases où quelqu'un a commencé, permis]
  it.each([
    ['PJ', 'rapide', pcSlow, [], true],
    ['PJ', 'rapide', pcSlow, [pcFast], true],
    ['PJ', 'rapide', pcSlow, [npcFast], false],
    ['PJ', 'rapide', pcSlow, [pcSlow], false],
    ['PJ', 'rapide', pcSlow, [npcSlow], false],
    ['PJ', 'lent', pcFast, [npcFast, pcSlow], true],
    ['PJ', 'lent', pcFast, [npcSlow], false],
    ['PNJ', 'rapide', npcSlow, [pcFast], true],
    ['PNJ', 'rapide', npcSlow, [pcFast, npcFast], true],
    ['PNJ', 'rapide', npcSlow, [pcSlow], false],
    ['PNJ', 'rapide', npcSlow, [npcSlow], false],
    ['PNJ', 'lent', npcFast, [pcFast, npcFast, pcSlow, npcSlow], true],
  ])('%s vers %s, après le début de %j', (_camp, _vers, mine, started, allowed) => {
    const me = mine();
    const encounter = combat([me, ...playedIn(...started.map((make) => make()))]);

    expect(canToggleSpeed(encounter, me)).toBe(allowed);
  });

  it('ne se change plus une fois le tour joué, ni pour un boss', () => {
    const played = combatant({ activated: true });
    const boss = combatant({ type: 'adversary', isBoss: true });

    expect(canToggleSpeed(combat([played]), played)).toBe(false);
    expect(canToggleSpeed(combat([boss]), boss)).toBe(false);
    expect(speedButtonState(combat([boss]), boss, rights(true))).toBeNull();
  });

  it('grise le bouton ; le réglage et le MJ permettent de forcer', () => {
    const me = pcSlow();
    const encounter = combat([me, ...playedIn(npcFast())]);

    expect(speedButtonState(encounter, me, rights(false))).toEqual({ grayed: true, usable: false });
    expect(speedButtonState(encounter, me, rights(true))).toEqual({ grayed: true, usable: true });
    expect(speedButtonState(encounter, me, rights(true, 'none'))?.usable).toBe(false);
    expect(speedButtonState(encounter, me, rights(false, 'all'))?.usable).toBe(true);
    const stranger = combatant({ isOwner: false });
    expect(speedButtonState(combat([stranger]), stranger, rights(false))?.usable).toBe(false);
  });
});

describe('tour rapide interdit : le clic suit « qui peut utiliser un bouton grisé »', () => {
  const barred = (turnSpeed: 'fast' | 'slow') =>
    combatant({ type: 'character', turnSpeed, statuses: ['surprised'] });

  it.each([
    ['none', false, false],
    ['none', true, false],
    ['gm', false, false],
    ['gm', true, true],
    ['all', false, true],
    ['all', true, true],
  ] as const)('réglage %s, MJ %s : utilisable %s', (force, isGM, usable) => {
    for (const usability of ['warn', 'none'] as const) {
      const given = { isGM, force, usability };
      const slow = barred('slow');
      const fast = barred('fast');
      expect(speedButtonState(combat([slow]), slow, given)?.usable).toBe(usable);
      expect(turnButtonState(combat([fast]), fast, given).usable).toBe(usable);
    }
  });

  it('Advanced Encounters bloquant : refusé même à qui peut forcer', () => {
    const fast = barred('fast');
    const given = { isGM: true, force: 'all' as const, usability: 'block' as const };
    expect(turnButtonState(combat([fast]), fast, given).usable).toBe(false);
  });
});

describe('entrées d’un acteur', () => {
  const boss = (id: string, turnSpeed: 'fast' | 'slow') =>
    combatant({ id, type: 'adversary', turnSpeed, isBoss: true, actorId: 'boss' });

  it('rend les deux entrées d’un boss, la rapide d’abord', () => {
    const encounter = combat([boss('lente', 'slow'), pcSlow(), boss('rapide', 'fast')]);

    const entries = actorCombatants(encounter, { id: 'boss' });

    expect(entries.map((c) => c.id)).toEqual(['rapide', 'lente']);
  });

  it('montre l’entrée qui joue, sinon la dernière dont le tour a commencé (#94)', () => {
    const fast = boss('rapide', 'fast');
    const slow = boss('lente', 'slow');

    // Aucun tour commencé (début du combat, ou round suivant) : la dernière jouée, la lente.
    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(slow);
    // Le tour rapide commence et se joue.
    fast.activated = true;
    expect(turnEntry(combat([fast, slow], { turn: 0 }), [fast, slow])).toBe(fast);
    // Tour rapide fini, jusqu'au début du tour lent (phase des adversaires lents comprise).
    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(fast);
    // Le tour lent commence, puis se termine : il reste affiché.
    slow.activated = true;
    expect(turnEntry(combat([fast, slow], { turn: 1 }), [fast, slow])).toBe(slow);
    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(slow);
    expect(turnEntry(combat([]), [])).toBeNull();
  });

  it('un boss qui ne joue que son tour lent le montre dès son début', () => {
    const fast = boss('rapide', 'fast');
    const slow = boss('lente', 'slow');
    slow.activated = true;

    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(slow);
  });

  it('fait attendre les PJ lents tant que le boss n’a pas joué son tour rapide', () => {
    const fast = boss('rapide', 'fast');
    const me = pcSlow();
    const encounter = combat([me, fast, boss('lente', 'slow')]);

    expect(canStartTurn(encounter, me)).toBe(false);
    fast.activated = true;
    expect(canStartTurn(encounter, me)).toBe(true);
  });

  it('distingue les jetons d’un même acteur', () => {
    const a = combatant({ id: 'a', actorId: 'x', tokenId: 'ta' });
    const b = combatant({ id: 'b', actorId: 'x', tokenId: 'tb' });
    const encounter = combat([a, b]);
    const ids = (...args: Parameters<typeof actorCombatants>) =>
      actorCombatants(...args).map((c) => c.id);

    expect(ids(encounter, { id: 'x' })).toEqual(['a', 'b']);
    expect(ids(encounter, { id: 'x' }, 'tb')).toEqual(['b']);
    // Jeton non lié : seul le sien compte, même s'il n'est pas dans le combat.
    expect(ids(encounter, { id: 'x', isToken: true, token: { id: 'ta' } })).toEqual(['a']);
    expect(ids(encounter, { id: 'x', isToken: true, token: { id: 'tc' } })).toEqual([]);
    // Jeton lié absent du combat : les combattants de l'acteur.
    expect(ids(encounter, { id: 'x' }, 'tc')).toEqual(['a', 'b']);
  });
});

describe('pastilles', () => {
  it('lit les groupes d’Advanced Encounters, le groupe de base sans nom', () => {
    const me = combatant({
      flags: {
        actionsAvailableGroups: [
          { max: 3, remaining: 1, used: 2, name: 'base' },
          { max: 1, remaining: 1, used: 0, name: 'Coup rapide' },
        ],
        reactionsAvailable: [{ max: 1, remaining: 0, used: 1, name: 'base' }],
      },
    });

    expect(pipRows(me)).toEqual([
      { kind: 'action', name: null, max: 3, remaining: 1 },
      { kind: 'action', name: 'Coup rapide', max: 1, remaining: 1 },
      { kind: 'reaction', name: null, max: 1, remaining: 0 },
    ]);
  });

  it('ne rend rien sans flags', () => {
    expect(pipRows(combatant({}))).toEqual([]);
  });
});

describe('boutons d’action grisés', () => {
  const rights = { isGM: false, force: 'gm' as const };
  const flags = (actions: number, reactions: number) => ({
    actionsAvailableGroups: [{ name: 'base', max: 3, remaining: actions }],
    reactionsAvailable: [{ name: 'base', max: 1, remaining: reactions }],
  });
  const mine = (actions = 3, reactions = 1) => combatant({ flags: flags(actions, reactions) });
  const playing = (me: ReturnType<typeof mine>) => combat([me], { turn: 0 });

  it('ne grise rien sans combat démarré ni entrée', () => {
    const me = mine();
    expect(actionButtonState('act1', null, me, rights)).toEqual({ grayed: false, usable: true });
    expect(actionButtonState('act1', combat([me], { started: false }), me, rights).grayed).toBe(
      false,
    );
  });

  it.each(['act1', 'act2', 'act3', 'free'] as const)(
    'grise %s hors du tour, réaction et spéciale non',
    (cost) => {
      const me = mine();
      const encounter = combat([me]);
      expect(actionButtonState(cost, encounter, me, rights).grayed).toBe(true);
      expect(actionButtonState('reaction', encounter, me, rights).grayed).toBe(false);
      expect(actionButtonState('special', encounter, me, rights).grayed).toBe(false);
    },
  );

  it.each([
    [3, 'act1', false],
    [1, 'act1', false],
    [0, 'act1', true],
    [1, 'act2', true],
    [2, 'act2', false],
    [2, 'act3', true],
    [3, 'act3', false],
    [0, 'free', false],
  ] as const)('%i action(s) restante(s) : %s grisé = %s', (remaining, cost, grayed) => {
    const me = mine(remaining);
    expect(actionButtonState(cost, playing(me), me, rights).grayed).toBe(grayed);
  });

  it('grise la réaction quand il n’en reste plus, même hors du tour', () => {
    const me = mine(3, 0);
    expect(actionButtonState('reaction', combat([me]), me, rights).grayed).toBe(true);
    expect(actionButtonState('reaction', playing(me), me, rights).grayed).toBe(true);
  });

  const withGroups = (kind: 'actionsAvailableGroups' | 'reactionsAvailable', groups: object[]) =>
    combatant({ flags: { [kind]: groups } });

  it.each([
    ['ordinaire 0, réservée 1', 0, 'act1', true],
    ['ordinaire 1, réservée 1', 1, 'act1', false],
    ['ordinaire 1, réservée 1', 1, 'act2', true],
    ['ordinaire 2, réservée 1', 2, 'act3', true],
  ] as const)('%s : %i ordinaire(s), %s grisé = %s (#139)', (_, base, cost, grayed) => {
    const me = withGroups('actionsAvailableGroups', [
      { name: 'base', max: 3, remaining: base },
      { name: 'Flurry', max: 1, remaining: 1, filter: 'cards.flurry' },
    ]);
    expect(actionButtonState(cost, playing(me), me, rights).grayed).toBe(grayed);
  });

  it('ne partage pas un coût entre deux groupes ordinaires (#139)', () => {
    const me = withGroups('actionsAvailableGroups', [
      { name: 'base', max: 3, remaining: 1 },
      { name: 'bonus', max: 1, remaining: 1 },
    ]);
    expect(actionButtonState('act2', playing(me), me, rights).grayed).toBe(true);
  });

  it('une réaction réservée ne dégrise pas les autres réactions (#139)', () => {
    const me = withGroups('reactionsAvailable', [
      { name: 'base', max: 1, remaining: 0 },
      { name: 'Guard', max: 1, remaining: 1, filter: 'cards.guard' },
    ]);
    expect(actionButtonState('reaction', combat([me]), me, rights).grayed).toBe(true);
  });

  it('demande à Advanced Encounters ce que l’action peut payer (#139)', () => {
    const accepted = {};
    const me = Object.assign(mine(0), { canUseItem: (item: object) => item === accepted });
    const grayed = (item: object, encounter = playing(me)) =>
      actionButtonState('act1', encounter, me, rights, { item }).grayed;
    expect(grayed(accepted)).toBe(false);
    expect(grayed({})).toBe(true);
    // Payable, mais hors du tour.
    expect(grayed(accepted, combat([me]))).toBe(true);
  });

  it('compte un groupe supplémentaire', () => {
    const me = combatant({
      flags: {
        actionsAvailableGroups: [
          { name: 'base', max: 3, remaining: 0 },
          { name: 'bonus', max: 1, remaining: 1 },
        ],
      },
    });
    expect(actionButtonState('act1', playing(me), me, rights).grayed).toBe(false);
  });

  it('laisse cliquer selon le réglage « forcer »', () => {
    const me = mine(0);
    const encounter = playing(me);
    const usable = (r: Parameters<typeof actionButtonState>[3]) =>
      actionButtonState('act1', encounter, me, r).usable;
    expect(usable({ isGM: false, force: 'gm' })).toBe(false);
    expect(usable({ isGM: true, force: 'gm' })).toBe(true);
    expect(usable({ isGM: false, force: 'all' })).toBe(true);
    expect(usable({ isGM: true, force: 'none' })).toBe(false);
  });

  it('un bouton non grisé reste utilisable', () => {
    const me = mine();
    expect(actionButtonState('act1', playing(me), me, rights).usable).toBe(true);
  });
});
