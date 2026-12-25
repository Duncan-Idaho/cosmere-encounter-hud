// Crée le monde de démonstration, par l'API de Foundry, depuis une session MJ.
import type { Page } from '@playwright/test';
import { DEMO } from './demo';

/** L'utilisateur joueur existe déjà (mise en place du kit, ou `assurerUtilisateur`). */
export async function seedWorld(page: Page): Promise<void> {
  await page.evaluate(async (names) => {
    const waitFor = async (what: string, test: () => boolean) => {
      const limit = Date.now() + 30_000;
      while (!test()) {
        if (Date.now() > limit) throw new Error(`monde de démonstration : ${what} attendu en vain`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    };
    const fromPack = async (packId: string, test: (entry: any) => boolean, what: string) => {
      const documents = await game.packs.get(packId).getDocuments();
      const found = documents.filter(test).sort((a: any, b: any) => a.name.localeCompare(b.name));
      if (!found.length) throw new Error(`monde de démonstration : ${what} absent de ${packId}`);
      return found;
    };

    // Argon 6 demande au MJ, une fois, de choisir son style : le dialogue couvrirait les essais (et prend le
    // clavier). Le style reste classique ; l'essai des styles le change lui-même.
    if (game.settings.settings.has('enhancedcombathud.styleOnboarding')) {
      await game.settings.set('enhancedcombathud', 'styleOnboarding', true);
    }
    // Le socle propose une fois au MJ d'ajouter ses actions : la fenêtre couvrirait les essais.
    await game.settings.set('cosmere-enhanced-system', 'actionsOffered', 'yes');
    // Quench parcourt les fichiers (instantanés) avant chaque lancement, même chez un joueur.
    const permissions = foundry.utils.deepClone(game.permissions);
    permissions.FILES_BROWSE = [...new Set([...permissions.FILES_BROWSE, CONST.USER_ROLES.PLAYER])];
    await game.settings.set('core', 'permissions', permissions);

    const player = game.users.getName(names.player);

    const character = await Actor.create({
      name: names.character,
      type: 'character',
      ownership: { default: 0, [player.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
      system: { attributes: { str: { value: 2 }, spd: { value: 2 }, wil: { value: 2 } } },
    });
    await player.update({ character: character.id });

    const weapons = await fromPack('cosmere-rpg.items', (i) => i.type === 'weapon', 'arme');
    await character.createEmbeddedDocuments(
      'Item',
      weapons.slice(0, 2).map((weapon: any) => {
        const data = weapon.toObject();
        data.system.equipped = true;
        return data;
      }),
    );

    // Le pack accorde ses actions de façon asynchrone, puis se retire de l'acteur.
    const [pack] = await fromPack(
      'cosmere-rpg.actions',
      (i) => i.system.id === 'basic-actions-pack',
      'pack d’actions de base',
    );
    await character.createEmbeddedDocuments('Item', [pack.toObject()]);
    await waitFor('octroi du pack d’actions', () => {
      const ids = character.actions.map((a: any) => a.system.id);
      // Le socle donne ses actions avec le pack de base.
      return (
        ids.length >= 18 && !ids.includes('basic-actions-pack') && ids.includes('ces-stand-up')
      );
    });

    const adversary = await Actor.create({
      name: names.adversary,
      type: 'adversary',
      system: { role: 'rival' },
    });
    const boss = await Actor.create({
      name: names.boss,
      type: 'adversary',
      system: { role: 'boss' },
    });

    const scene = await Scene.create({
      name: names.scene,
      width: 2000,
      height: 2000,
      padding: 0,
      grid: { size: 100, distance: 5, units: 'ft' },
      tokenVision: false,
    });
    await scene.activate();
    const tokens = await scene.createEmbeddedDocuments(
      'Token',
      [character, adversary, boss].map((actor, index) => ({
        name: actor.name,
        actorId: actor.id,
        actorLink: true,
        x: 300 + index * 300,
        y: 500,
      })),
    );

    const combat = await Combat.create({ scene: scene.id, active: true });
    await combat.createEmbeddedDocuments(
      'Combatant',
      tokens.map((token: any) => ({
        tokenId: token.id,
        sceneId: scene.id,
        actorId: token.actorId,
      })),
    );
    await waitFor('second combattant du boss', () => combat.combatants.size === 4);
    await combat.startCombat();
  }, DEMO);
}
