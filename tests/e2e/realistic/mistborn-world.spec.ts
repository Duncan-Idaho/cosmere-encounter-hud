// Ce que le monde Mistborn doit contenir, quel que soit le contenu exact des compendiums.
import { expect, test } from '../fixtures';
import { ADVERSARIES, REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';
import { METALS } from './seed-mistborn';

test.skip(UNIVERSE !== 'mistborn', 'essais du monde Mistborn');

test('le personnage complet et l’allomancien sont en place', async ({ gm }) => {
  const world = await gm.evaluate((names) => {
    const describe = (name: string) => {
      const actor = game.actors.getName(name);
      const count = (type: string) => actor.items.filter((i: any) => i.type === type).length;
      return {
        ancestry: count('ancestry'),
        culture: count('culture'),
        path: count('path'),
        talents: count('talent'),
        equippedWeapons: actor.items.filter((i: any) => i.type === 'weapon' && i.system.equipped)
          .length,
        actions: actor.actions.map((a: any) => a.system.id as string) as string[],
        powers: actor.items
          .filter((i: any) => i.type === 'power')
          .map((i: any) => i.system.id as string) as string[],
        // Objets venus d'un compendium qui n'est pas du Handbook.
        foreign: actor.items
          .map((i: any) => (i._stats.compendiumSource ?? '') as string)
          .filter((s: string) => s && !s.startsWith('Compendium.cosmere-rpg-mistborn-handbook.'))
          .length,
        hurt: actor.system.resources.hea.value < actor.system.resources.hea.max.value,
        investiture: actor.system.resources.inv.value as number,
        playerOwns: actor.testUserPermission(game.users.getName(names.player), 'OWNER') as boolean,
      };
    };
    return { hero: describe(names.hero), allomancer: describe(names.allomancer) };
  }, REALISTIC);

  for (const actor of [world.hero, world.allomancer]) {
    expect(actor).toMatchObject({ ancestry: 1, culture: 1, playerOwns: true, hurt: false });
    expect(actor.foreign).toBe(0);
    expect(actor.actions).toEqual(expect.arrayContaining(['move', 'strike']));
    expect(actor.equippedWeapons).toBeGreaterThanOrEqual(2);
  }
  expect(world.hero.path).toBe(1);
  expect(world.hero.talents).toBeGreaterThanOrEqual(10);
  expect(world.hero.actions.length).toBeGreaterThanOrEqual(30);
  // Voie héroïque et voie de Fils-des-brumes.
  expect(world.allomancer.path).toBe(2);
  expect(world.allomancer.talents).toBeGreaterThanOrEqual(12);
  expect(world.allomancer.investiture).toBeGreaterThan(0);
  expect(world.allomancer.powers).toEqual(
    expect.arrayContaining(METALS.map((metal) => `${metal}-allomancy`)),
  );
  expect(world.allomancer.actions).toEqual(
    expect.arrayContaining(['drink-vial', ...METALS.map((metal) => `burn-${metal}`)]),
  );
});

test('les adversaires viennent du compendium, tels quels, dans un combat démarré', async ({
  gm,
}) => {
  const adversaries = await findAdversaries(gm);
  expect(Object.keys(adversaries)).toEqual(ADVERSARIES.map((a) => a.key));

  for (const { name } of Object.values(adversaries)) {
    const world = await gm.evaluate(async (actorName) => {
      const actor = game.actors.getName(actorName);
      const source = await (globalThis as any).fromUuid(actor._stats.compendiumSource);
      const items = (doc: any) => doc.items.map((i: any) => `${i.type}:${i.name}`).sort();
      return {
        source: actor._stats.compendiumSource as string,
        items: items(actor),
        sourceItems: items(source),
        entries: game.combat.combatants.filter((c: any) => c.actorId === actor.id).length,
        role: actor.system.role as string,
      };
    }, name);
    expect(world.source).toMatch(/^Compendium\.cosmere-rpg-mistborn-worldguide\./);
    expect(world.items).toEqual(world.sourceItems);
    // Advanced Encounters donne au boss un second combattant.
    expect(world.entries).toBe(world.role === 'boss' ? 2 : 1);
  }
  expect(adversaries.boss!.role).toBe('boss');
  expect(await gm.evaluate(() => game.combat.started)).toBe(true);
});
