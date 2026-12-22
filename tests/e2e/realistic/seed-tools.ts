// Gestes communs aux peuplements des deux univers, posés dans la page (`globalThis.seedTools`) : les
// scripts de chaque univers s'en servent depuis `page.evaluate`, qui n'a pas accès aux imports.
import type { Page } from '@playwright/test';

export async function installSeedTools(page: Page, universe: string): Promise<void> {
  await page.evaluate((universe) => {
    const fail = (what: string): never => {
      throw new Error(`monde ${universe} : ${what}`);
    };
    const waitFor = async (what: string, test: () => boolean) => {
      const limit = Date.now() + 30_000;
      while (!test()) {
        if (Date.now() > limit) fail(`${what} attendu en vain`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    };
    const documents = async (packId: string): Promise<any[]> => {
      const pack = game.packs.get(packId) ?? fail(`compendium ${packId} absent`);
      // Ordre stable : deux lancements font les mêmes choix.
      return (await pack.getDocuments()).sort(
        (a: any, b: any) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      );
    };
    const find = (list: any[], test: (item: any) => boolean, what: string) =>
      list.find(test) ?? fail(`${what} introuvable`);
    // L'objet tel quel, avec son origine, comme un glisser-déposer depuis le compendium.
    const copy = (item: any): any => (game.items as any).fromCompendium(item);
    // Type et identifiant du système : indépendants de la langue.
    const pick = (list: any[], type: string, id: string) =>
      copy(find(list, (i) => i.type === type && i.system.id === id, `${type} ${id}`));
    const talentsOf = (list: any[], path: string) =>
      list.filter((i) => i.type === 'talent' && i.system.path === path).map(copy);
    const attributes = (values: Record<string, number>) =>
      Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
    const ranks = (values: Record<string, number>) =>
      Object.fromEntries(Object.entries(values).map(([key, rank]) => [key, { rank }]));

    // Les packs et le kit accordent leurs actions de façon asynchrone et se retirent, dans un
    // ordre qui leur est propre : attendre le retrait, puis la fin des ajouts.
    // Un pack peut ne rien ajouter (actions déjà là).
    const grant = async (actor: any, source: any) => {
      // Au banc, le module d'essai suit les hooks et les demandes au serveur. Ce qui attendait déjà (un dialogue
      // d'accueil d'un module, ouvert à son activation) n'est pas de l'octroi.
      const repos = (globalThis as any)[Symbol.for('banc.repos')];
      repos?.oublier();
      await actor.createEmbeddedDocuments('Item', [copy(source)]);
      await waitFor(
        `retrait de ${source.name}`,
        () => !actor.items.some((i: any) => i.name === source.name),
      );
      if (repos) {
        if (!(await repos.attendre(30_000))) fail(`octroi de ${source.name} attendu en vain`);
        return;
      }
      // `npm run demo` n'a pas le module d'essai (le monde est pour l'humain) : rien n'y dit la fin de l'octroi.
      let count = -1;
      while (count !== [...actor.actions].length) {
        count = [...actor.actions].length;
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
    };

    // Un personnage humain du Handbook, à `player`, avec les deux packs d'actions, santé et
    // focalisation pleines. Armes portées : seules celles de `held` sont tenues (main principale,
    // puis secondaire), comme un jeu d'armes ; les autres restent dans l'inventaire. Le système ne
    // compte pas les mains : tout équiper donnerait une fiche impossible, et une barre de frappes
    // trop longue.
    const createCharacter = async (spec: {
      handbook: string;
      player: any;
      name: string;
      culture: string;
      heroicPath: string;
      weapons: string[];
      held: string[];
      system: object;
      extra: any[];
    }) => {
      const load = (pack: string) => documents(`${spec.handbook}.${pack}`);
      const items = await load('items');
      const gear = spec.weapons.map((id) => {
        const data = pick(items, 'weapon', id);
        const hand = spec.held.indexOf(id);
        if (hand >= 0) {
          data.system.equipped = true;
          data.system.equip.hand = hand === 0 ? 'main_hand' : 'off_hand';
        }
        return data;
      });
      const uniform = pick(items, 'armor', 'uniform');
      uniform.system.equipped = true;

      const actor = await Actor.create({
        name: spec.name,
        type: 'character',
        ownership: { default: 0, [spec.player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        prototypeToken: { actorLink: true },
        system: spec.system,
      });
      await actor.createEmbeddedDocuments('Item', [
        pick(await load('ancestries'), 'ancestry', 'human'),
        pick(await load('cultures'), 'culture', spec.culture),
        pick(await load('heroic-paths'), 'path', spec.heroicPath),
        ...gear,
        uniform,
        ...spec.extra,
      ]);
      // « Basic Actions Pack » et « Common Actions Pack » du Handbook.
      for (const actionPack of (await load('actions')).filter((i) => i.type === 'equipment')) {
        await grant(actor, actionPack);
      }
      // Leur maximum n'est connu qu'une fois l'acteur complet.
      await actor.update({
        'system.resources.hea.value': actor.system.resources.hea.max.value,
        'system.resources.foc.value': actor.system.resources.foc.max.value,
      });
      return actor;
    };

    // Investiture pleine ; fixée à la main si rien ne l'a donnée.
    const fillInvestiture = async (actor: any) => {
      const inv = actor.system.resources.inv;
      await actor.update(
        inv.max.value > 0
          ? { 'system.resources.inv.value': inv.max.value }
          : { 'system.resources.inv': { value: 6, max: { useOverride: true, override: 6 } } },
      );
    };

    // Les adversaires importés tels quels, choisis par leur nom ou leur rôle.
    const importAdversaries = async (
      packId: string,
      wanted: { key: string; pattern?: string; role?: string }[],
    ) => {
      const bestiary = game.packs.get(packId);
      const entries = await documents(packId);
      const adversaries = [];
      for (const { key, pattern, role } of wanted) {
        const entry = find(
          entries,
          (a) => (pattern ? new RegExp(pattern, 'i').test(a.name) : a.system.role === role),
          `adversaire ${key}`,
        );
        adversaries.push(await game.actors.importFromCompendium(bestiary, entry.id));
      }
      return adversaries;
    };

    // Scène, jetons (les deux personnages, puis les adversaires) et combat démarré.
    const stage = async (sceneName: string, actors: any[]) => {
      const scene = await Scene.create({
        name: sceneName,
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
      const tokens = actors.map((actor, index) => {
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
      await waitFor(
        'second combattant du boss',
        () => combat.combatants.size === actors.length + 1,
      );
      await combat.startCombat();
    };

    (globalThis as any).seedTools = {
      waitFor,
      documents,
      find,
      copy,
      pick,
      talentsOf,
      attributes,
      ranks,
      grant,
      createCharacter,
      fillInvestiture,
      importAdversaries,
      stage,
    };
  }, universe);
}
