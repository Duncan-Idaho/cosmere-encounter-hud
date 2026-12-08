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
    `${ID}.actions`,
    ({ describe, it, assert, before, after }) => {
      const character = () => game.user.character ?? game.actors.getName('Personnage démo');
      const ids = () =>
        character()
          .actions.filter((a) => !a.isStrikeAction)
          .map((a) => a.system.id)
          .sort();

      const waitFor = async (what, test) => {
        const limit = Date.now() + 20_000;
        while (!(await test())) {
          if (Date.now() > limit) assert.fail(`${what} attendu en vain`);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      };
      const hud = () => document.querySelector('.extended-combat-hud');
      const panel = (title) => hud()?.querySelector(`.actions-container[data-title="${title}"]`);
      /** Les noms listés par le panneau d'un coût. */
      const listed = async (cost) => {
        const button = ui.ARGON.components.main.find(
          (p) => p.constructor.name === `CosmereActionPanel${cost}`,
        )?.buttons[0];
        return button ? button.panel._buttons.map((b) => b.item.name) : [];
      };

      describe('Actions lues sur un acteur réel', () => {
        before(async () => {
          await ui.ARGON.bind(character());
          await waitFor('barre d’actions', () => panel('1 action'));
        });
        after(() => ui.ARGON.bind(null));

        it('range les actions de l’acteur par coût', async () => {
          const expected = character()
            .actions.filter((a) => !a.isStrikeAction && a.system.activation.cost.type === 'rea')
            .map((a) => a.name)
            .sort((a, b) => a.localeCompare(b));
          assert.isNotEmpty(expected);
          await waitFor('panneau des réactions', async () => (await listed('Reaction')).length);
          assert.deepEqual(await listed('Reaction'), expected);
        });

        it('n’y met pas les frappes des armes', async () => {
          const strikes = character()
            .actions.filter((a) => a.isStrikeAction)
            .map((a) => a.name);
          assert.isNotEmpty(strikes);
          const all = [];
          for (const cost of ['Act1', 'Act2', 'Act3', 'Free', 'Reaction', 'Special']) {
            all.push(...(await listed(cost)));
          }
          for (const name of strikes) assert.notInclude(all, name);
        });
      });

      describe('Pack d’actions', () => {
        let before_;
        before(async () => {
          before_ = ids();
          await character()
            .actions.find((a) => a.system.id === 'dodge')
            .delete();
          await ui.ARGON.bind(character());
          await waitFor('bouton du pack', () => panel('Action pack'));
        });
        after(() => ui.ARGON.bind(null));

        it('est accordé sans doublon', async () => {
          const press = new MouseEvent('mouseup', { button: 0, bubbles: true });
          panel('Action pack').querySelector('.action-element').dispatchEvent(press);
          const choice = 'dialog button[data-action="common-actions-pack"]';
          await waitFor('confirmation', () => document.querySelector(choice));
          document.querySelector(choice).click();
          await waitFor('octroi', () => ids().includes('dodge'));
          await waitFor('retrait du pack', () => !ids().includes('common-actions-pack'));
          assert.deepEqual(ids(), before_);
        });
      });
    },
    { displayName: 'Encounter HUD : actions' },
  );
});
