// Peuple le monde Stormlight, par l'API de Foundry, depuis une session MJ. Le contenu vient des
// compendiums des modules installés : rien n'en est écrit ici que de quoi les chercher.
import type { Page } from '@playwright/test';
import { ADVERSARIES, MOVEMENT_KEYS, REALISTIC } from './demo';

const HANDBOOK = 'cosmere-rpg-stormlight-handbook';
const WORLD_GUIDE = 'cosmere-rpg-stormlight-worldguide';

export async function seedStormlight(page: Page): Promise<void> {
  await page.evaluate(
    async ({ names, wanted, handbook, guide, listedPower }) => {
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
      const find = (list: any[], test: (item: any) => boolean, what: string) => {
        const found = list.find(test);
        if (!found) throw new Error(`monde Stormlight : ${what} introuvable`);
        return found;
      };
      // L'objet tel quel, avec son origine, comme un glisser-déposer depuis le compendium.
      const copy = (item: any): any => (game.items as any).fromCompendium(item);
      // Type et identifiant du système : indépendants de la langue.
      const pick = (list: any[], type: string, id: string) =>
        copy(find(list, (i) => i.type === type && i.system.id === id, `${type} ${id}`));

      const items = await documents(`${handbook}.items`);
      const ancestries = await documents(`${handbook}.ancestries`);
      const cultures = await documents(`${handbook}.cultures`);
      const heroic = await documents(`${handbook}.heroic-paths`);
      const radiantPaths = await documents(`${handbook}.radiant-paths`);
      const surges = await documents(`${handbook}.surges`);
      const actions = await documents(`${handbook}.actions`);

      const player = await User.create({ name: names.player, role: CONST.USER_ROLES.PLAYER });

      // Armes portées : seules celles de `held` sont tenues (main principale, puis secondaire),
      // comme un jeu d'armes ; les autres restent dans l'inventaire. Le système ne compte pas les
      // mains : tout équiper donnerait une fiche impossible, et une barre de frappes trop longue.
      const equipped = (weapons: string[], held: string[], armor: string) => {
        const gear = weapons.map((id) => {
          const data = pick(items, 'weapon', id);
          const hand = held.indexOf(id);
          if (hand >= 0) {
            data.system.equipped = true;
            data.system.equip.hand = hand === 0 ? 'main_hand' : 'off_hand';
          }
          return data;
        });
        const uniform = pick(items, 'armor', armor);
        uniform.system.equipped = true;
        return [...gear, uniform];
      };
      const talentsOf = (list: any[], path: string) =>
        list.filter((i) => i.type === 'talent' && i.system.path === path).map(copy);

      // Les packs et le kit accordent leurs actions de façon asynchrone et se retirent, dans un
      // ordre qui leur est propre : attendre le retrait, puis un nombre d'actions qui ne bouge plus.
      // Un pack peut ne rien ajouter (actions déjà là).
      const grant = async (actor: any, source: any) => {
        await actor.createEmbeddedDocuments('Item', [copy(source)]);
        await waitFor(
          `retrait de ${source.name}`,
          () => !actor.items.some((i: any) => i.name === source.name),
        );
        let count = -1;
        while (count !== [...actor.actions].length) {
          count = [...actor.actions].length;
          await new Promise((resolve) => setTimeout(resolve, 1_000));
        }
      };

      const createCharacter = async (spec: {
        name: string;
        heroicPath: string;
        weapons: string[];
        held: string[];
        system: object;
        extra: any[];
      }) => {
        const actor = await Actor.create({
          name: spec.name,
          type: 'character',
          ownership: { default: 0, [player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
          prototypeToken: { actorLink: true },
          system: spec.system,
        });
        await actor.createEmbeddedDocuments('Item', [
          pick(ancestries, 'ancestry', 'human'),
          pick(cultures, 'culture', 'alethi'),
          pick(heroic, 'path', spec.heroicPath),
          ...equipped(spec.weapons, spec.held, 'uniform'),
          ...spec.extra,
        ]);
        // « Basic Actions Pack » et « Common Actions Pack » du Handbook.
        for (const actionPack of actions.filter((i) => i.type === 'equipment')) {
          await grant(actor, actionPack);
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
        heroicPath: 'warrior',
        weapons: ['longspear', 'sidesword', 'shortbow', 'knife', 'shield'],
        held: ['sidesword', 'shield'],
        system: {
          level: 6,
          attributes: attributes({ str: 3, spd: 3, int: 1, wil: 2, awa: 2, pre: 1 }),
          skills: ranks({ ath: 2, agi: 2, hwp: 3, lwp: 2, prc: 2, lea: 1, med: 1 }),
        },
        extra: talentsOf(heroic, 'warrior'),
      });
      await player.update({ character: hero.id });

      // Marchevent : voie radieuse et ses talents, surges Adhésion et Gravitation, talents de
      // l'arbre de la Gravitation.
      const surge = (id: string) =>
        find(surges, (i) => i.type === 'power' && i.system.id === id, `surge ${id}`);
      // L'arbre de la Gravitation : celui dont un talent exige des rangs dans cette surge.
      const nodes = (tree: any) => Object.values<any>(tree.system.toObject().nodes);
      const tree = find(
        surges,
        (i) =>
          i.type === 'talent_tree' &&
          nodes(i).some((node) =>
            Object.values<any>(node.prerequisites ?? {}).some((p) => p.skill === 'grv'),
          ),
        'arbre de la Gravitation',
      );
      // Le pouvoir dont une action est dans la liste intégrée du fork d'Advanced Encounters (#91),
      // trouvé par l'empreinte de son action, comme le fork la calcule.
      const movementKey = async (systemId: string) => {
        const data = new TextEncoder().encode(`cosmere-advanced-encounters/movement:${systemId}`);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
        return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
      };
      let listed: any;
      for (const item of surges.filter((i) => i.type === 'power')) {
        for (const action of item.actions ?? []) {
          if ((await movementKey(action.system.id)) === listedPower) listed ??= item;
        }
      }
      if (!listed) throw new Error('monde Stormlight : pouvoir de la liste du fork introuvable');
      const resolve = (uuid: string): Promise<any> => (globalThis as any).fromUuid(uuid);
      const treeTalents = await Promise.all(
        nodes(tree)
          .filter((node) => node.type === 'talent')
          .map(async (node) => copy(await resolve(node.uuid))),
      );
      const radiant = await createCharacter({
        name: names.radiant,
        heroicPath: 'leader',
        weapons: ['longspear', 'sidesword', 'knife'],
        held: ['sidesword', 'knife'],
        system: {
          level: 6,
          attributes: attributes({ str: 2, spd: 3, int: 1, wil: 3, awa: 2, pre: 2 }),
          skills: ranks({ grv: 3, adh: 2, ath: 2, hwp: 2, lea: 2 }),
          // Le système ne déduit pas la vitesse de vol d'une surge.
          movement: { fly: { rate: { useOverride: true, override: 40 } } },
        },
        extra: [
          pick(radiantPaths, 'path', 'windrunner'),
          ...talentsOf(radiantPaths, 'windrunner'),
          copy(surge('adh')),
          copy(surge('grv')),
          copy(listed),
          ...treeTalents,
        ],
      });
      await grant(
        radiant,
        find(actions, (i) => i.system.id === 'stormlight-actions-kit', 'kit de Fulgiflamme'),
      );
      // Investiture pleine ; fixée à la main si rien ne l'a donnée.
      const inv = radiant.system.resources.inv;
      await radiant.update(
        inv.max.value > 0
          ? { 'system.resources.inv.value': inv.max.value }
          : { 'system.resources.inv': { value: 6, max: { useOverride: true, override: 6 } } },
      );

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
      handbook: HANDBOOK,
      guide: WORLD_GUIDE,
      listedPower: MOVEMENT_KEYS.listedPower,
    },
  );
}
