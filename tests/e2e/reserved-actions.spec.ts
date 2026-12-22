// Actions réservées par un autre module : un bouton n'est actif que si un seul groupe peut payer son coût (#139).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { glyphs, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

const AE = 'cosmere-advanced-encounters';
const FILTER = 'cosmere-encounter-hud-tests.reserved';
/** La seule que le groupe réservé accepte, une autre à une action, une à deux actions. */
const ACCEPTED = 'Essai acceptée';
const OTHER = 'Essai refusée';
const DOUBLE = 'Essai double';

/** Les boutons d'essai actifs, tiroirs +N compris. */
const active = (page: Page) =>
  page.evaluate(
    (names) =>
      [...ui.ARGON.itemButtons]
        .filter((b: any) => b.applyGrayed && b.element.isConnected && names.includes(b.item.name))
        .filter((b: any) => !b.element.classList.contains('ceh-grayed'))
        .map((b: any) => b.item.name as string)
        .sort(),
    [ACCEPTED, OTHER, DOUBLE],
  );

/** Les actions ordinaires restantes. */
const setBase = (gm: Page, remaining: number) =>
  gm.evaluate(
    async ({ name, scope, remaining }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      const groups = foundry.utils.deepClone(combatant.getFlag(scope, 'actionsAvailableGroups'));
      const base = groups.find((g: any) => g.name === 'base');
      base.remaining = remaining;
      await combatant.setFlag(scope, 'actionsAvailableGroups', groups);
    },
    { name: DEMO.character, scope: AE, remaining },
  );

test('une action réservée ne dégrise que ce qu’elle peut payer', async ({ gm, player, marque }) => {
  test.skip(process.env.E2E_ENCOUNTERS === 'upstream', "propre au fork d'Advanced Encounters");

  // Un filtre s'enregistre sur chaque client, comme le fait Advanced Cards.
  for (const page of [gm, player]) {
    await page.evaluate(
      ({ scope, filter, accepted }) =>
        game.modules
          .get(scope)
          .api.registerActionFilter(filter, ({ item }: any) => item.name === accepted),
      { scope: AE, filter: FILTER, accepted: ACCEPTED },
    );
  }
  await gm.evaluate(
    async ({ actor, items, scope, filter }) => {
      await game.actors.getName(actor).createEmbeddedDocuments('Item', items);
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === actor);
      await combatant.markActivated();
      await game.combat.setCurrentTurnFromCombatant(combatant);
      await game.modules
        .get(scope)
        .api.addActionGroup(combatant, { name: 'Flurry', count: 1, filter });
    },
    {
      actor: DEMO.character,
      scope: AE,
      filter: FILTER,
      items: [ACCEPTED, OTHER, DOUBLE].map((name) =>
        marquer(
          {
            name,
            type: 'action',
            system: {
              activation: {
                type: 'utility',
                cost: { type: 'act', value: name === DOUBLE ? 2 : 1 },
              },
            },
          },
          marque,
        ),
      ),
    },
  );
  expect(await attendreRepos(gm)).toBe(true);

  await openTokenHud(player);
  await expect.poll(() => glyphs(player, 'action', 'Flurry')).toBe('1/1');
  await settled(player);
  expect(await active(player)).toEqual([ACCEPTED, DOUBLE, OTHER].sort());

  // Une ordinaire et une réservée : de quoi payer une action, pas deux.
  await setBase(gm, 1);
  await expect.poll(() => active(player)).toEqual([ACCEPTED, OTHER].sort());

  // La réservée seule : elle ne paie que l'action de son filtre.
  await setBase(gm, 0);
  await expect.poll(() => active(player)).toEqual([ACCEPTED]);
});
