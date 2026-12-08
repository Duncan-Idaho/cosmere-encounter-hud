// Tests d'intégration lancés dans Foundry par Quench (Mocha / Chai), en MJ puis en joueur.
// Ils s'appuient sur le monde de démonstration (tests/e2e/demo.ts) et le laissent comme ils l'ont trouvé.

const ID = 'cosmere-encounter-hud-tests';

Hooks.on('quenchReady', (quench) => {
    quench.registerBatch(
        `${ID}.environnement`,
        ({ describe, it, assert }) => {
            describe('Environnement', () => {
                it('tourne sur Foundry V13 et le système Cosmere', () => {
                    assert.equal(game.release.generation, 13);
                    assert.equal(game.system.id, 'cosmere-rpg');
                });

                it('a Argon et Advanced Encounters actifs', () => {
                    assert.isTrue(game.modules.get('enhancedcombathud')?.active);
                    assert.isTrue(game.modules.get('cosmere-advanced-encounters')?.active);
                });

                it('expose les classes d’Argon', () => {
                    assert.isFunction(CONFIG.ARGON?.CORE?.CoreHud);
                });
            });
        },
        { displayName: 'Encounter HUD : environnement' },
    );

    quench.registerBatch(
        `${ID}.systeme`,
        ({ describe, it, assert, before, after }) => {
            // Le personnage de l'utilisateur : celui du joueur, ou pour le MJ celui de la démo.
            const character = () => game.user.character ?? game.actors.getName('Personnage démo');

            describe('Données du système lues par le HUD', () => {
                it('liste les actions par actor.actions', () => {
                    const ids = character().actions.map((a) => a.system.id);
                    assert.includeMembers(ids, ['move', 'strike', 'unarmed-attack']);
                });

                it('donne une frappe à chaque arme', () => {
                    const weapons = character().items.filter((i) => i.type === 'weapon');
                    assert.isNotEmpty(weapons);
                    for (const weapon of weapons) assert.isOk(weapon.strikeAction, weapon.name);
                });
            });

            describe('Droits sur le personnage', () => {
                let focus;
                before(() => (focus = character().system.resources.foc.value));
                after(() => character().update({ 'system.resources.foc.value': focus }));

                it('permet de modifier la concentration', async () => {
                    await character().update({ 'system.resources.foc.value': 1 });
                    assert.equal(character().system.resources.foc.value, 1);
                });
            });
        },
        { displayName: 'Encounter HUD : système' },
    );
});
