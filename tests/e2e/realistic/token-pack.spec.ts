// Le cas de la recette : un chanteur du World Guide posé en jeton non lié reçoit un pack du
// Handbook. Rien de ces modules n'est écrit ici que des noms.
import { expect, test } from '../fixtures';
import { panel } from '../hud';
import { UNIVERSE } from './demo';

const HANDBOOK_ID = 'cosmere-rpg-stormlight-handbook';
const WORLDGUIDE_ID = 'cosmere-rpg-stormlight-worldguide';
const SCENE = 'Jetons non liés';

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

// Le monde est partagé. La scène entière : sans canvas, Foundry échoue à supprimer un jeton seul.
test.afterEach(async ({ gm }) => {
  await gm.evaluate(async (name) => {
    const scene = game.scenes.getName(name);
    const actors = scene?.tokens.map((t: any) => t.actorId as string) ?? [];
    await scene?.delete();
    await Actor.deleteDocuments(actors);
  }, SCENE);
});

const CASES = [
  { singer: 'Warform Singer', pack: 'Basic Actions Pack' },
  { singer: 'Nimbleform Singer', pack: 'Common Actions Pack' },
];

for (const { singer, pack } of CASES) {
  test(`${pack} du Handbook sur le jeton d'un ${singer}`, async ({ gm }) => {
    // Le Handbook n'est lié que si sa copie sur le poste est complète.
    test.skip(
      !(await gm.evaluate((id) => !!game.modules.get(id)?.active, HANDBOOK_ID)),
      'Stormlight Handbook absent du poste',
    );
    // Les notes de version (système, Advanced Encounters) couvrent le HUD à la première connexion.
    await gm.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
    const { uuid, before, granted } = await gm.evaluate(
      async ({ singer, pack, handbook, worldguide, sceneName }) => {
        const bestiary = game.packs.get(
          `${worldguide}.stormlight-world-guide-adversaries-and-bestiary`,
        );
        const entry = (await bestiary.getIndex()).find((e: any) => e.name === singer);
        const actor = await game.actors.importFromCompendium(bestiary, entry._id);
        const scene = await Scene.create({ name: sceneName, width: 1000, height: 1000 });
        const [token] = await scene.createEmbeddedDocuments('Token', [
          { name: singer, actorId: actor.id, actorLink: actor.prototypeToken.actorLink },
        ]);
        if (token.actorLink) throw new Error('le jeton devait être non lié');
        const before = token.actor.actions.length as number;
        const documents = await game.packs.get(`${handbook}.actions`).getDocuments();
        const item = documents.find((i: any) => i.name === pack);
        const granted = item.system.events.find((r: any) => r.handler.type === 'grant-items')
          .handler.items.length as number;
        await token.actor.createEmbeddedDocuments('Item', [item]);
        return { uuid: token.actor.uuid as string, before, granted };
      },
      { singer, pack, handbook: HANDBOOK_ID, worldguide: WORLDGUIDE_ID, sceneName: SCENE },
    );
    const state = () =>
      gm.evaluate(async (id) => {
        const actor = await fromUuid(id);
        return {
          actions: actor.actions.length as number,
          packs: actor.items.filter((i: any) => i.name.endsWith('Actions Pack')).length as number,
        };
      }, uuid);

    // Chaque entrée accordée apporte une action : elle-même, ou la frappe de l'arme.
    await expect.poll(state).toEqual({ actions: before + granted, packs: 0 });

    // Toutes les actions de l'acteur ont leur bouton : par coût, ou dans le panneau de frappe.
    await gm.evaluate(async (id) => ui.ARGON.bind(await fromUuid(id)), uuid);
    const hud = gm.locator('.extended-combat-hud');
    await expect(panel(hud, '1 action')).toBeVisible();
    await expect(panel(hud, 'Reaction')).toBeVisible();
    const { names, unarmed } = await gm.evaluate(async (id) => {
      const actions = (await fromUuid(id)).actions.filter((a: any) => !a.isStrikeAction);
      const isUnarmed = (a: any) => a.system.id === 'unarmed';
      return {
        names: actions.filter((a: any) => !isUnarmed(a)).map((a: any) => a.name as string),
        unarmed: actions.filter(isUnarmed).map((a: any) => a.uuid as string),
      };
    }, uuid);
    // L'attaque à mains nues, que les deux packs accordent, est dans les frappes (unarmed.spec.ts).
    expect(unarmed).toHaveLength(1);
    await expect(panel(hud, 'Strikes').locator(`[data-uuid="${unarmed[0]}"]`)).toHaveCount(1);
    const shown = new Set<string>();
    for (const title of [
      '1 action',
      '2 actions',
      '3 actions',
      'Free Action',
      'Reaction',
      'Special',
    ]) {
      if (!(await panel(hud, title).count())) continue;
      await panel(hud, title).locator('.action-element').click();
      const open = hud.locator('.features-container.show .feature-element');
      await expect(open.first()).toBeVisible();
      for (const text of await open.allInnerTexts()) shown.add(text.trim().toLowerCase());
      await panel(hud, title).locator('.action-element').click();
    }
    const hidden = names.filter(
      (name: string) => ![...shown].some((s) => s.includes(name.toLowerCase())),
    );
    expect(hidden).toEqual([]);
  });
}
