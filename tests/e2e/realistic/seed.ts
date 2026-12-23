// Peuple le monde Stormlight, par l'API de Foundry, depuis une session MJ. Le contenu vient des
// compendiums des modules installés : rien n'en est écrit ici que de quoi les chercher.
import type { Page } from '@playwright/test';
import { ADVERSARIES, MOVEMENT_KEYS, REALISTIC } from './demo';
import { installSeedTools } from './seed-tools';

const HANDBOOK = 'cosmere-rpg-stormlight-handbook';
const WORLD_GUIDE = 'cosmere-rpg-stormlight-worldguide';

export async function seedStormlight(page: Page): Promise<void> {
  await installSeedTools(page, 'Stormlight');
  await page.evaluate(
    async ({ names, wanted, handbook, guide, listedPower }) => {
      const tools = (globalThis as any).seedTools;
      const { documents, find, copy, pick, talentsOf, attributes, ranks, grant } = tools;
      const heroic = await documents(`${handbook}.heroic-paths`);
      const radiantPaths = await documents(`${handbook}.radiant-paths`);
      const surges = await documents(`${handbook}.surges`);
      const actions = await documents(`${handbook}.actions`);

      const player = game.users.getName(names.player);
      const createCharacter = (spec: object) =>
        tools.createCharacter({ handbook, player, culture: 'alethi', ...spec });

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
        find(surges, (i: any) => i.type === 'power' && i.system.id === id, `surge ${id}`);
      // L'arbre de la Gravitation : celui dont un talent exige des rangs dans cette surge.
      const nodes = (tree: any) => Object.values<any>(tree.system.toObject().nodes);
      // La surge est dans `skill` jusqu'à Cosmere 3.1, dans `skills[].key` à partir de la 3.2.
      const requiresGravitation = (p: any) =>
        p.skill === 'grv' || Object.values<any>(p.skills ?? {}).some((s) => s.key === 'grv');
      const tree = find(
        surges,
        (i: any) =>
          i.type === 'talent_tree' &&
          nodes(i).some((node) =>
            Object.values<any>(node.prerequisites ?? {}).some(requiresGravitation),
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
      for (const item of surges.filter((i: any) => i.type === 'power')) {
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
        find(actions, (i: any) => i.system.id === 'stormlight-actions-kit', 'kit de Fulgiflamme'),
      );
      await tools.fillInvestiture(radiant);

      const adversaries = await tools.importAdversaries(
        `${guide}.stormlight-world-guide-adversaries-and-bestiary`,
        wanted,
      );
      await tools.stage(names.scene, [hero, radiant, ...adversaries]);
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
