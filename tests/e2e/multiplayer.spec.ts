import { expect, test } from './fixtures';
import { DEMO } from './demo';

test('MJ et joueur dans le même essai : le tour du joueur arrive chez le MJ', async ({
    gm,
    player,
}) => {
    expect(await gm.evaluate(() => game.user.isGM)).toBe(true);
    expect(
        await player.evaluate((name) => {
            const character = game.actors.getName(name.character);
            const adversary = game.actors.getName(name.adversary);
            return {
                isGM: game.user.isGM,
                user: game.user.name,
                ownsCharacter: character.isOwner,
                ownsAdversary: adversary.isOwner,
            };
        }, DEMO),
    ).toEqual({ isGM: false, user: DEMO.player, ownsCharacter: true, ownsAdversary: false });

    try {
        // Comme le suivi d'Advanced Encounters : marquer activé, puis prendre le tour.
        const combatantId = await player.evaluate(async (name) => {
            const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
            await combatant.markActivated();
            await game.combat.setCurrentTurnFromCombatant(combatant);
            return combatant.id as string;
        }, DEMO.character);

        await expect
            .poll(() => gm.evaluate(() => game.combat.combatant?.id ?? null))
            .toBe(combatantId);

        await player.evaluate(() => game.combat.nextTurn());
        await expect.poll(() => gm.evaluate(() => game.combat.turn)).toBeNull();
    } finally {
        // Remet le combat dans l'état initial pour les essais suivants.
        await gm.evaluate(async () => {
            await game.combat.update({ turn: null });
            for (const combatant of game.combat.combatants) await combatant.resetActivation();
        });
    }
});
