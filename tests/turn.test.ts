import { describe, expect, it } from 'vitest';
import {
  actorCombatants,
  canEndTurn,
  canStartTurn,
  canToggleSpeed,
  phaseOf,
  pipRows,
  turnEntry,
} from '../src/combat/turn';
import { combat, combatant } from './fake-combat';

const pcFast = () => combatant({ type: 'character', turnSpeed: 'fast' });
const npcFast = () => combatant({ type: 'adversary', turnSpeed: 'fast' });
const pcSlow = () => combatant({ type: 'character', turnSpeed: 'slow' });
const npcSlow = () => combatant({ type: 'adversary', turnSpeed: 'slow' });
const onePerPhase = () => [pcFast(), npcFast(), pcSlow(), npcSlow()];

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

  it('est refusé une fois activé, ou sur le combattant d’un autre', () => {
    const activated = combatant({ activated: true });
    const stranger = combatant({ isOwner: false });

    expect(canStartTurn(combat([activated]), activated)).toBe(false);
    expect(canStartTurn(combat([stranger]), stranger)).toBe(false);
  });
});

describe('finir le tour', () => {
  it('vaut pour le combattant courant que l’on possède', () => {
    const me = pcSlow();
    const other = npcSlow();

    expect(canEndTurn(combat([me, other], { turn: 0 }), me)).toBe(true);
    expect(canEndTurn(combat([me, other], { turn: 1 }), me)).toBe(false);
    expect(canEndTurn(combat([me, other]), me)).toBe(false);
    const stranger = combatant({ isOwner: false });
    expect(canEndTurn(combat([stranger], { turn: 0 }), stranger)).toBe(false);
  });
});

describe('vitesse', () => {
  it('se change tant que le combattant n’est pas activé', () => {
    expect(canToggleSpeed(pcSlow())).toBe(true);
    expect(canToggleSpeed(combatant({ activated: true }))).toBe(false);
    expect(canToggleSpeed(combatant({ isOwner: false }))).toBe(false);
  });

  it('ne se change pas pour un boss', () => {
    expect(canToggleSpeed(combatant({ type: 'adversary', isBoss: true }))).toBe(false);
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

  it('propose la rapide, puis la lente, et l’entrée courante en priorité', () => {
    const fast = boss('rapide', 'fast');
    const slow = boss('lente', 'slow');

    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(fast);
    fast.activated = true;
    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(slow);
    expect(turnEntry(combat([fast, slow], { turn: 0 }), [fast, slow])).toBe(fast);
    slow.activated = true;
    expect(turnEntry(combat([fast, slow]), [fast, slow])).toBe(slow);
    expect(turnEntry(combat([]), [])).toBeNull();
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
