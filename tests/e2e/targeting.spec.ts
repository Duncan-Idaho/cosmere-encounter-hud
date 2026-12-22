// Sélecteur de cibles d'Argon sur les frappes (#56), avec canvas : il lui faut un jeton.
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { openTokenHud } from './hud';

test('une frappe ouvre le sélecteur de cibles, une cible le referme et lance le jet', async ({
  player: page,
}) => {
  await page.evaluate(async (name) => {
    // Le guide d'Argon (première ouverture) est une fenêtre de plus : hors sujet ici.
    await game.settings.set('enhancedcombathud', 'targetPickerGuideShown', true);
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
  }, DEMO.character);
  await openTokenHud(page);

  const uuid = await page.evaluate(
    (name) =>
      game.actors.getName(name).items.find((i: any) => i.type === 'weapon' && i.system.equipped)
        .strikeAction.uuid as string,
    DEMO.character,
  );
  await page.locator(`.extended-combat-hud [data-uuid="${uuid}"]`).click();
  // Le sélecteur n'écrit son compte qu'au mouvement de la souris.
  await expect(page.locator('.ech-target-picker')).toHaveCount(1);
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320);
  await expect(page.locator('.ech-target-picker')).toContainText('0/1');
  await expect(page.locator('dialog.roll-configuration')).toHaveCount(0);

  await page.evaluate((name) => {
    (globalThis as any).canvas.tokens.placeables
      .find((t: any) => t.name === name)
      .setTarget(true, { releaseOthers: true });
  }, DEMO.adversary);
  await expect(page.locator('.ech-target-picker')).toHaveCount(0);
  await expect(page.locator('dialog.roll-configuration')).toBeVisible();
  expect(await page.evaluate(() => game.user.targets.size)).toBe(1);
});
