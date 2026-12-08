import { describe, expect, it, vi } from 'vitest';
import { actionPackChoices, grantActionPack, packTargets } from '../src/actions/pack';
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

const STORMLIGHT = 'cosmere-rpg-stormlight-handbook.actions';
const MISTBORN = 'cosmere-rpg-mistborn-handbook.actions';
const SYSTEM = 'cosmere-rpg.actions';

const choices = (...handbooks: string[]) =>
  actionPackChoices((compendium) => handbooks.includes(compendium));

describe('actionPackChoices', () => {
  it('propose les packs du système sans Handbook', () => {
    expect(choices()).toEqual([
      expect.objectContaining({ key: 'basic-actions-pack', label: 'Basic Actions Pack' }),
      expect.objectContaining({ key: 'common-actions-pack', label: 'Common Actions Pack' }),
    ]);
    expect(choices().map((choice) => choice.compendium)).toEqual([SYSTEM, SYSTEM]);
  });

  it('les remplace par ceux du Handbook présent', () => {
    for (const handbook of [STORMLIGHT, MISTBORN]) {
      expect(
        choices(handbook).map(({ key, label, compendium }) => [key, label, compendium]),
      ).toEqual([
        ['basic-actions-pack', 'Basic Actions Pack', handbook],
        ['common-actions-pack', 'Common Actions Pack', handbook],
      ]);
    }
  });

  it('distingue les univers quand les deux Handbooks sont là', () => {
    const both = choices(STORMLIGHT, MISTBORN);

    expect(both.map((choice) => choice.label)).toEqual([
      'Basic Actions Pack (Stormlight)',
      'Common Actions Pack (Stormlight)',
      'Basic Actions Pack (Mistborn)',
      'Common Actions Pack (Mistborn)',
    ]);
    expect(new Set(both.map((choice) => choice.key)).size).toBe(4);
  });
});

describe('grantActionPack', () => {
  const document = (name: string, id?: string) => ({
    name,
    system: { id },
    toObject: () => ({ name }),
  });
  const move = document('Move', 'move');

  it('crée le pack du système sur chaque cible', async () => {
    const targets = [actor('a'), actor('b')];
    const read = vi.fn().mockResolvedValue([move, document('Pack commun', 'common-actions-pack')]);

    await grantActionPack(choices()[1]!, targets, read);

    expect(read).toHaveBeenCalledWith(SYSTEM);
    for (const target of targets) {
      expect(target.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
        { name: 'Pack commun' },
      ]);
    }
  });

  it('trouve à son nom le pack du Handbook, sans identifiant', async () => {
    const target = actor('a');
    const read = vi.fn().mockResolvedValue([move, document('Basic Actions Pack')]);

    await grantActionPack(choices(STORMLIGHT)[0]!, [target], read);

    expect(read).toHaveBeenCalledWith(STORMLIGHT);
    expect(target.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      { name: 'Basic Actions Pack' },
    ]);
  });

  it('échoue quand le pack est introuvable, sans rien créer', async () => {
    const target = actor('a');

    await expect(grantActionPack(choices()[0]!, [target], async () => [move])).rejects.toThrow(
      'basic-actions-pack',
    );
    expect(target.createEmbeddedDocuments).not.toHaveBeenCalled();
  });
});
