// Peuple le monde Stormlight, par l'API de Foundry, depuis une session MJ. Le contenu vient des
// compendiums du système et des modules du poste : rien n'en est écrit ici que de quoi les chercher.
import type { Page } from '@playwright/test';
import { ADVERSARIES, REALISTIC } from './demo';

const WORLD_GUIDE = 'cosmere-rpg-stormlight-worldguide';

export async function seedStormlight(page: Page): Promise<void> {
  await page.evaluate(
    async ({ names, wanted, guide }) => {
      const waitFor = async (what: string, test: () => boolean) => {
        const limit = Date.now() + 30_000;
        while (!test()) {
          if (Date.now() > limit) throw new Error(`monde Stormlight : ${what} attendu en vain`);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      };
      const documents = async (packId: string): Promise<any[]> => {
        const pack = game.packs.get(packId);
        if (!pack) throw new Error(`monde Stormlight : compendium ${packId} absent`);
        // Ordre stable : deux lancements font les mêmes choix.
        return (await pack.getDocuments()).sort(
          (a: any, b: any) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
        );
      };
      const pick = (list: any[], test: (item: any) => boolean, what: string) => {
        const found = list.find(test);
        if (!found) throw new Error(`monde Stormlight : ${what} introuvable`);
        return found.toObject();
      };

      const items = await documents('cosmere-rpg.items');
      const ancestries = await documents('cosmere-rpg.ancestries');
      const cultures = await documents('cosmere-rpg.cultures');
      const paths = await documents('cosmere-rpg.heroic-paths');
      const actions = await documents('cosmere-rpg.actions');
      const features = await documents(`${guide}.stormlight-world-guide-adversary-features`);

      const player = await User.create({ name: names.player, role: CONST.USER_ROLES.PLAYER });

      const equipped = (list: string[]) =>
        list.map((name) => {
          const data = pick(items, (i) => i.name === name, name);
          data.system.equipped = true;
          return data;
        });

      const createCharacter = async (spec: {
        name: string;
        path: string;
        talents: number;
        gear: string[];
        system: object;
        extra?: object[];
      }) => {
        const actor = await Actor.create({
          name: spec.name,
          type: 'character',
          ownership: { default: 0, [player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
          prototypeToken: { actorLink: true },
          system: spec.system,
        });
        const talents = paths
          .filter((i) => i.type === 'talent' && i.system.path === spec.path)
          .slice(0, spec.talents)
          .map((i) => i.toObject());
        await actor.createEmbeddedDocuments('Item', [
          pick(ancestries, (i) => i.type === 'ancestry', 'ascendance'),
          pick(cultures, (i) => i.name === 'Alethi', 'culture'),
          pick(paths, (i) => i.type === 'path' && i.system.id === spec.path, `voie ${spec.path}`),
          ...talents,
          ...equipped(spec.gear),
          ...(spec.extra ?? []),
        ]);
        // Les packs accordent leurs actions de façon asynchrone, puis se retirent de l'acteur.
        const packs = actions.filter((i) => i.system.id.endsWith('actions-pack'));
        for (const actionPack of packs) {
          await actor.createEmbeddedDocuments('Item', [actionPack.toObject()]);
          await waitFor(`octroi de ${actionPack.name}`, () => {
            const ids = actor.actions.map((a: any) => a.system.id as string);
            return ids.includes('move') && !ids.includes(actionPack.system.id);
          });
        }
        // Santé et focalisation pleines : leur maximum n'est connu qu'une fois l'acteur complet.
        await actor.update({
          'system.resources.hea.value': actor.system.resources.hea.max.value,
          'system.resources.foc.value': actor.system.resources.foc.max.value,
        });
        return actor;
      };

      const attributes = (values: Record<string, number>) =>
        Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
      const ranks = (values: Record<string, number>) =>
        Object.fromEntries(Object.entries(values).map(([key, rank]) => [key, { rank }]));

      const hero = await createCharacter({
        name: names.hero,
        path: 'warrior',
        talents: 100,
        gear: ['Longspear', 'Sidesword', 'Shortbow', 'Knife', 'Shield', 'Uniform'],
        system: {
          level: 6,
          attributes: attributes({ str: 3, spd: 3, int: 1, wil: 2, awa: 2, pre: 1 }),
          skills: ranks({ ath: 2, agi: 2, hwp: 3, lwp: 2, prc: 2, lea: 1, med: 1 }),
        },
      });
      await player.update({ character: hero.id });

      // Sans la voie radieuse (Handbook), la Gravitation vient d'un pouvoir de surge créé ici, qui
      // débloque la compétence, et des actions de surge du World Guide, telles quelles.
      const surgeActions = features
        .filter((i) => i.type === 'action' && i.system.type === 'stormlight')
        .filter((i) => /gravit|lashing/i.test(i.name))
        .map((i) => i.toObject());
      const radiant = await createCharacter({
        name: names.radiant,
        path: 'leader',
        talents: 4,
        gear: ['Longspear', 'Knife', 'Uniform'],
        system: {
          level: 6,
          attributes: attributes({ str: 2, spd: 3, int: 1, wil: 3, awa: 2, pre: 2 }),
          skills: ranks({ grv: 2, adh: 1, ath: 2, hwp: 2, lea: 2 }),
          movement: { fly: { rate: { useOverride: true, override: 40 } } },
          resources: { inv: { value: 6, max: { useOverride: true, override: 6 } } },
        },
        extra: [
          {
            name: 'Gravitation',
            type: 'power',
            // Le système tire la compétence de l'identifiant du pouvoir.
            system: { id: 'grv', type: 'surge' },
          },
          ...surgeActions,
        ],
      });

      const bestiaryId = `${guide}.stormlight-world-guide-adversaries-and-bestiary`;
      const bestiary = game.packs.get(bestiaryId);
      const entries = await documents(bestiaryId);
      const adversaries = [];
      for (const { key, pattern, role } of wanted) {
        const entry = entries.find((a) =>
          pattern ? new RegExp(pattern, 'i').test(a.name) : a.system.role === role,
        );
        if (!entry) throw new Error(`monde Stormlight : adversaire ${key} introuvable`);
        adversaries.push(await game.actors.importFromCompendium(bestiary, entry.id));
      }

      const scene = await Scene.create({
        name: names.scene,
        width: 3000,
        height: 2000,
        padding: 0,
        grid: { size: 100, distance: 5, units: 'ft' },
        tokenVision: false,
      });
      await scene.activate();
      const places = [
        [500, 1200],
        [900, 1200],
        [500, 500],
        [900, 500],
        [1500, 500],
      ];
      // Le jeton prototype de l'acteur (image, taille, lien), posé à sa place.
      const tokens = [hero, radiant, ...adversaries].map((actor: any, index) => {
        const [x, y] = places[index]!;
        return { ...actor.prototypeToken.toObject(), actorId: actor.id, x, y };
      });
      const placed = await scene.createEmbeddedDocuments('Token', tokens);

      const combat = await Combat.create({ scene: scene.id, active: true });
      await combat.createEmbeddedDocuments(
        'Combatant',
        placed.map((token: any) => ({
          tokenId: token.id,
          sceneId: scene.id,
          actorId: token.actorId,
        })),
      );
      // Advanced Encounters ajoute au boss un second combattant.
      await waitFor('second combattant du boss', () => combat.combatants.size === 6);
      await combat.startCombat();
    },
    {
      names: REALISTIC,
      wanted: [...ADVERSARIES] as { key: string; pattern?: string; role?: string }[],
      guide: WORLD_GUIDE,
    },
  );
}
