import { afterEach, describe, expect, it, vi } from 'vitest';
import { completeActionPack, type PackItem, type PackRule } from '../src/actions/token-pack';

const doc = (type: string, name: string, id?: string) => ({
  type,
  name,
  system: { id },
  toObject: () => ({ name }),
});

const documents: Record<string, ReturnType<typeof doc>> = {
  aid: doc('action', 'Aid', 'aid'),
  dodge: doc('action', 'Dodge', 'dodge'),
  rope: doc('equipment', 'Rope'),
  fist: doc('weapon', 'Fist', 'unarmed'),
};

function grant(uuids: string[], extra: object = {}): PackRule {
  return {
    event: 'add-to-actor',
    handler: { type: 'grant-items', items: uuids.map((uuid) => ({ uuid })), ...extra },
  };
}
const remove = (uuid: string): PackRule => ({
  event: 'add-to-actor',
  handler: { type: 'remove-items', items: [uuid] },
});

/** Un pack sans `system.id`, comme un module peut en livrer en objet d'équipement. */
function setup(rules: PackRule[], owned: ReturnType<typeof doc>[] = []) {
  const actor = {
    documentName: 'Actor',
    items: owned,
    createEmbeddedDocuments: vi.fn().mockResolvedValue([]),
  };
  const item = {
    type: 'equipment',
    name: 'Pack',
    system: { events: rules },
    parent: actor,
    delete: vi.fn().mockResolvedValue(undefined),
  };
  documents.self = item as never;
  return { actor, item: item as unknown as PackItem & typeof item };
}

const resolve = async (uuid: string) => documents[uuid] ?? null;
const skipped = () => false;

afterEach(() => {
  delete documents.self;
});

describe('completeActionPack : pack que le système laisse fermé', () => {
  it('accorde les actions puis retire le pack', async () => {
    const { actor, item } = setup([grant(['aid', 'dodge']), remove('self')]);

    await completeActionPack(item, skipped, resolve);

    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      { name: 'Aid' },
      { name: 'Dodge' },
    ]);
    expect(item.delete).toHaveBeenCalled();
  });

  it('accorde aussi l’arme livrée avec les actions', async () => {
    const { actor, item } = setup([grant(['aid', 'fist']), remove('self')]);

    await completeActionPack(item, skipped, resolve);

    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [
      { name: 'Aid' },
      { name: 'Fist' },
    ]);
    expect(item.delete).toHaveBeenCalled();
  });

  it('ne recrée pas une action déjà là, reconnue par son `system.id`', async () => {
    const { actor, item } = setup(
      [grant(['aid', 'dodge']), remove('self')],
      [doc('action', 'Aide', 'aid')],
    );

    await completeActionPack(item, skipped, resolve);

    expect(actor.createEmbeddedDocuments).toHaveBeenCalledWith('Item', [{ name: 'Dodge' }]);
    expect(item.delete).toHaveBeenCalled();
  });

  it('ne fait rien quand le système traite l’ajout lui-même', async () => {
    const { actor, item } = setup([grant(['aid']), remove('self')]);

    await completeActionPack(item, () => true, resolve);

    expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(item.delete).not.toHaveBeenCalled();
  });

  it.each([
    ['sans retrait de lui-même', [grant(['aid'])]],
    ['qui retire autre chose', [grant(['aid']), remove('rope')]],
    ['qui accorde aussi de l’équipement', [grant(['aid', 'rope']), remove('self')]],
    ['qui n’accorde qu’une arme', [grant(['fist']), remove('self')]],
    ['qui demande un choix', [grant(['aid'], { pickOne: true }), remove('self')]],
    ['désactivé', [{ ...grant(['aid']), disabled: true }, remove('self')]],
    ['dont rien n’est trouvé', [grant(['missing']), remove('self')]],
  ] as [string, PackRule[]][])('laisse en place un objet %s', async (_label, rules) => {
    const { actor, item } = setup(rules);

    await completeActionPack(item, skipped, resolve);

    expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    expect(item.delete).not.toHaveBeenCalled();
  });

  it('ignore un objet sans événements, ou créé dans un objet', async () => {
    const { actor, item } = setup([grant(['aid']), remove('self')]);
    item.parent = { ...actor, documentName: 'Item' };

    await completeActionPack(item, skipped, resolve);
    await completeActionPack({ ...item, system: {} } as PackItem, skipped, resolve);

    expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
  });
});
