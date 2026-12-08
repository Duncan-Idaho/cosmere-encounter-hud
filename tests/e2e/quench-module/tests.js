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

  quench.registerBatch(
    `${ID}.armes`,
    ({ describe, it, assert, before, after }) => {
      const HUD = 'cosmere-encounter-hud';
      const ARGON = 'enhancedcombathud';
      const character = () => game.user.character ?? game.actors.getName('Personnage démo');
      const waitFor = async (what, test, delay = 10_000) => {
        const limit = Date.now() + delay;
        while (!test()) {
          if (Date.now() > limit) throw new Error(`attendu en vain : ${what}`);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      };
      const hud = (selector) => ui.ARGON.element?.querySelector(selector);
      // Ce que la base enregistre de l'équipement.
      const stored = (item) => ({
        equipped: item._source.system.equipped,
        hand: item._source.system.equip?.hand ?? null,
      });
      const weapon = (name, twoHanded = false) => ({
        name,
        type: 'weapon',
        system: {
          id: name,
          traits: twoHanded ? { two_handed: { defaultActive: true, active: true } } : {},
        },
      });

      describe("Jeux d'armes et frappes", function () {
        // Les attentes dépassent les 2 s de Mocha : fiche et HUD se redessinent après coup.
        this.timeout(40_000);
        let actor, sword, knife, twin, pike, previous, flags;

        const strikeButton = (item) => hud(`[data-uuid="${item.strikeAction.uuid}"]`);
        const choose = async (set, slots) => {
          await actor.setFlag(ARGON, 'weaponSets', {
            [set]: {
              primary: slots.primary?.uuid ?? null,
              secondary: slots.secondary?.uuid ?? null,
            },
          });
          await ui.ARGON.components.weaponSets.render();
          hud(`.set-primary[data-set="${set}"]`).click();
        };

        before(async () => {
          actor = character();
          previous = actor.items
            .filter((i) => i.type === 'weapon')
            .map((i) => ({ _id: i.id, ...stored(i) }));
          flags = foundry.utils.deepClone(actor.flags[ARGON] ?? {});
          const created = await actor.createEmbeddedDocuments('Item', [
            weapon('essai-epee'),
            weapon('essai-couteau'),
            weapon('essai-jumeau'),
            weapon('essai-pique', true),
          ]);
          // L'ordre rendu n'est pas toujours celui de la demande : retrouver chacune par son nom.
          [sword, knife, twin, pike] = ['epee', 'couteau', 'jumeau', 'pique'].map((name) =>
            created.find((item) => item.name === `essai-${name}`),
          );
          await ui.ARGON.bind(actor);
          await waitFor('le HUD', () => hud('.weapon-sets .set'));
        });

        after(async () => {
          await actor.deleteEmbeddedDocuments('Item', [sword.id, knife.id, twin.id, pike.id]);
          await actor.updateEmbeddedDocuments(
            'Item',
            previous.map(({ _id, equipped, hand }) => ({
              _id,
              'system.equipped': equipped,
              'system.equip.hand': hand,
            })),
          );
          for (const key of ['weaponSets', 'activeWeaponSet']) {
            if (key in flags) await actor.setFlag(ARGON, key, flags[key]);
            else await actor.unsetFlag(ARGON, key);
          }
          await ui.ARGON.bind(null);
        });

        it('distingue les frappes par uuid, malgré des id identiques', () => {
          assert.equal(sword.strikeAction.id, knife.strikeAction.id);
          assert.notEqual(sword.strikeAction.uuid, knife.strikeAction.uuid);
        });

        it('écrit le jeu dans la fiche et range les autres armes', async () => {
          await choose('1', { primary: sword, secondary: knife });
          await waitFor('la fiche', () => knife.system.equipped && sword.system.equipped);

          assert.deepEqual(stored(sword), { equipped: true, hand: 'main_hand' });
          assert.deepEqual(stored(knife), { equipped: true, hand: 'off_hand' });
          const held = actor.items.filter(
            (i) => i.type === 'weapon' && i.system.equipped && !i.system.alwaysEquipped,
          );
          assert.sameMembers(
            held.map((i) => i.name),
            [sword.name, knife.name],
          );
          await waitFor('les boutons de frappe', () => strikeButton(sword) && strikeButton(knife));
        });

        it('écrit les mêmes champs que le bouton de la fiche', async () => {
          await actor.sheet.render({ force: true });
          const button = () =>
            actor.sheet.element.querySelector(
              `[data-item-id="${twin.id}"] [data-action="cycle-equip"]`,
            );
          await waitFor('le bouton de la fiche', button);
          button().click();
          await waitFor('la fiche', () => twin.system.equipped);

          // Déséquipée → main principale : ce que le jeu écrit pour la première case.
          assert.deepEqual(stored(twin), stored(sword));
          await actor.sheet.close();
        });

        it('suit la fiche quand on y équipe ou déséquipe', async () => {
          await ui.ARGON.bind(actor);
          await waitFor('la frappe', () => strikeButton(twin));

          await twin.update({ 'system.equipped': false });

          await waitFor('le retrait de la frappe', () => !strikeButton(twin));
          assert.isOk(strikeButton(sword));
        });

        it('refuse une arme à deux mains avec une autre, sans rien écrire', async () => {
          const equipment = () => [sword, knife, pike].map(stored);
          const wanted = equipment();
          let message;
          const hook = (notification) => (message = notification);
          const warn = ui.notifications.warn;
          ui.notifications.warn = hook;
          try {
            await choose('2', { primary: pike, secondary: knife });
            await waitFor('le message', () => message);
          } finally {
            ui.notifications.warn = warn;
          }

          assert.include(message, pike.name);
          assert.notInclude(message, `${HUD}.`, 'texte non traduit');
          assert.deepEqual(equipment(), wanted);
        });

        it('reconnaît l’attaque à mains nues par son identifiant', async () => {
          const unarmed = actor.actions.find((a) => a.system.id === 'unarmed-attack');
          await waitFor('le bouton à mains nues', () => hud(`[data-uuid="${unarmed.uuid}"]`));
        });
      });
    },
    { displayName: 'Encounter HUD : armes' },
  );
});
