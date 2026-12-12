// Peuple le monde Mistborn, par l'API de Foundry, depuis une session MJ. Comme pour Stormlight, le
// contenu vient des compendiums des modules installés : rien n'en est écrit ici que de quoi les
// chercher.
import type { Page } from '@playwright/test';
import { ADVERSARIES, REALISTIC } from './demo';
import { installSeedTools } from './seed-tools';

const HANDBOOK = 'cosmere-rpg-mistborn-handbook';
const WORLD_GUIDE = 'cosmere-rpg-mistborn-worldguide';

/** Métaux que l'allomancien sait brûler, avec leurs talents et une fiole de chacun. */
export const METALS = ['iron', 'steel', 'pewter'];

export async function seedMistborn(page: Page): Promise<void> {
  await installSeedTools(page, 'Mistborn');
  await page.evaluate(
    async ({ names, wanted, handbook, guide, metals }) => {
      const tools = (globalThis as any).seedTools;
      const { documents, find, copy, pick, talentsOf, attributes, ranks } = tools;

      const heroic = await documents(`${handbook}.heroic-paths`);
      const metalborn = await documents(`${handbook}.metalborn-paths`);
      const arts = await documents(`${handbook}.metallic-arts`);
      const items = await documents(`${handbook}.items`);

      const player = await User.create({ name: names.player, role: CONST.USER_ROLES.PLAYER });
      const createCharacter = (spec: object) =>
        tools.createCharacter({ handbook, player, culture: 'skaa', ...spec });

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

      const allomancer = await createCharacter({
        name: names.allomancer,
        heroicPath: 'agent',
        weapons: ['glass-dagger', 'dueling-cane', 'knife'],
        held: ['dueling-cane', 'glass-dagger'],
        system: {
          level: 6,
          attributes: attributes({ str: 2, spd: 3, int: 1, wil: 3, awa: 2, pre: 2 }),
          skills: ranks({ agi: 2, lwp: 2, stl: 2, prc: 2 }),
        },
        extra: [],
      });

      // La voie de Fils-des-brumes donne son talent d'éveil, qui demande un but d'entraînement :
      // le premier proposé est retenu.
      const answer = setInterval(() => {
        for (const dialog of document.querySelectorAll('dialog.application')) {
          const choice = dialog.querySelector<HTMLInputElement>('input[type=radio][name=choice]');
          if (!choice) continue;
          choice.click();
          dialog.querySelector<HTMLButtonElement>('button[data-action=submit]')?.click();
        }
      }, 500);
      try {
        await allomancer.createEmbeddedDocuments('Item', [pick(metalborn, 'path', 'mistborn')]);
        // L'éveil ajoute les actions des fioles en dernier.
        await tools.waitFor('éveil du Fils-des-brumes', () =>
          allomancer.actions.some((a: any) => a.system.id === 'drink-vial'),
        );
      } finally {
        clearInterval(answer);
      }
      // Les autres talents de la voie ; ceux que l'éveil a déjà donnés ne sont pas doublés.
      const owned = new Set(allomancer.items.map((i: any) => i.system.id));
      await allomancer.createEmbeddedDocuments(
        'Item',
        talentsOf(metalborn, 'mistborn').filter((talent: any) => !owned.has(talent.system.id)),
      );

      // Chaque métal : le pouvoir allomantique, les talents de son arbre, une fiole.
      const resolve = (uuid: string): Promise<any> => (globalThis as any).fromUuid(uuid);
      for (const metal of metals) {
        const power = find(
          arts,
          (i: any) => i.type === 'power' && i.system.id === `${metal}-allomancy`,
          `allomancie ${metal}`,
        );
        const tree = await resolve(power.system.talentTree);
        const talents = await Promise.all(
          Object.values<any>(tree.system.toObject().nodes)
            .filter((node) => node.type === 'talent')
            .map(async (node) => copy(await resolve(node.uuid))),
        );
        const vial = find(
          items,
          (i: any) => i.name.toLowerCase() === `${metal} vial`,
          `fiole ${metal}`,
        );
        await allomancer.createEmbeddedDocuments('Item', [copy(power), ...talents, copy(vial)]);
      }
      await tools.fillInvestiture(allomancer);

      const adversaries = await tools.importAdversaries(
        `${guide}.adversaries-and-bestiary`,
        wanted,
      );
      await tools.stage(names.scene, [hero, allomancer, ...adversaries]);
    },
    {
      names: REALISTIC,
      wanted: ADVERSARIES,
      handbook: HANDBOOK,
      guide: WORLD_GUIDE,
      metals: METALS,
    },
  );
}
