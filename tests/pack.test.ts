import { describe, expect, it, vi } from 'vitest';
import { grantActionPack, packTargets } from '../src/actions/pack';
import type { CosmereActionActor } from '../src/types/cosmere';

function actor(uuid: string, { type = 'character', isOwner = true } = {}) {
  return {
    uuid,
    type,
    isOwner,
    createEmbeddedDocuments: vi.fn().mockResolvedValue([]),
  } as unknown as CosmereActionActor;
}

const gm = { isGM: true, playersAllowed: false };
const player = { isGM: false, playersAllowed: true };

describe('packTargets', () => {
  const a = actor('a');
  const b = actor('b', { type: 'adversary' });

  it('prend l’acteur affiché sans sélection multiple', () => {
    expect(packTargets(a, [], gm)).toEqual([a]);
    expect(packTargets(a, [a], gm)).toEqual([a]);
    expect(packTargets(a, [b], gm)).toEqual([a]);
  });

  it('prend toute la sélection quand elle contient l’acteur affiché, sans doublon', () => {
    expect(packTargets(a, [a, b, a], gm)).toEqual([a, b]);
    expect(packTargets(a, [b, actor('c')], gm)).toEqual([a]);
  });

  it('refuse au joueur quand le réglage l’interdit, jamais au MJ', () => {
    expect(packTargets(a, [], { isGM: false, playersAllowed: false })).toEqual([]);
    expect(packTargets(a, [], gm)).toEqual([a]);
  });

  it('limite le joueur à ses propres acteurs', () => {
    const foreign = actor('c', { isOwner: false });
    expect(packTargets(a, [a, foreign], player)).toEqual([a]);
    expect(packTargets(foreign, [], player)).toEqual([]);
  });

  it('ignore les autres types d’acteur', () => {
    expect(packTargets(actor('v', { type: 'vehicle' }), [], gm)).toEqual([]);
  });
});

describe('grantActionPack', () => {
  it('crée le pack sur chaque cible', async () => {
    const targets = [actor('a'), actor('b')];
    const pack = { system: { id: 'common-actions-pack' }, toObject: () => ({ name: 'Pack' }) };
    const other = { system: { id: 'move' }, toObject: () => ({ name: 'Move' }) };

    await grantActionPack('common-actions-pack', targets, async () => [other, pack]);

    for (const target of targets) {
      expect(target.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [{ name: 'Pack' }]);
    }
  });

  it('échoue quand le pack est introuvable, sans rien créer', async () => {
    const target = actor('a');

    await expect(grantActionPack('basic-actions-pack', [target], async () => [])).rejects.toThrow(
      'basic-actions-pack',
    );
    expect(target.createEmbeddedDocuments).not.toHaveBeenCalled();
  });
});
