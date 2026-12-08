import { expect, test } from './fixtures';
import { DEMO, MODULES } from './demo';

test('le monde de démonstration est en place', async ({ gm }) => {
    const world = await gm.evaluate(
        ({ names, modules }) => {
            const actor = (name: string) => game.actors.getName(name);
            const character = actor(names.character);
            const player = game.users.getName(names.player);
            const combat = game.combat;
            return {
                inactiveModules: modules.filter((id) => !game.modules.get(id)?.active),
                weapons: character.items.filter((i: any) => i.type === 'weapon').length,
                actions: character.actions.map((a: any) => a.system.id as string),
                playerOwns: character.testUserPermission(player, 'OWNER'),
                playerCharacter: player?.character?.name,
                adversaryRole: actor(names.adversary)?.system.role,
                bossRole: actor(names.boss)?.system.role,
                combatStarted: combat?.started,
                combatants: combat?.combatants.map((c: any) => c.actor.name as string).sort(),
            };
        },
        { names: DEMO, modules: MODULES },
    );

    expect(world.inactiveModules).toEqual([]);
    expect(world.weapons).toBeGreaterThanOrEqual(2);
    // Pack d'actions de base : octroyé, puis retiré de l'acteur.
    expect(world.actions).toEqual(expect.arrayContaining(['move', 'strike', 'unarmed-attack']));
    expect(world.playerOwns).toBe(true);
    expect(world.playerCharacter).toBe(DEMO.character);
    expect(world.adversaryRole).toBe('rival');
    expect(world.bossRole).toBe('boss');
    expect(world.combatStarted).toBe(true);
    // Advanced Encounters donne au boss un second combattant réel.
    expect(world.combatants).toEqual([DEMO.adversary, DEMO.boss, DEMO.boss, DEMO.character].sort());
});
