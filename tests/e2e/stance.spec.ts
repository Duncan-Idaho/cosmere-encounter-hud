// La tuile de la posture tenue (#174) : la marque suit le geste du système, chez le joueur, sans rouvrir le HUD.
import { DEMO, MODULE_ID } from './demo';
import { expect, test } from './fixtures';
import { actionButton, openTokenHud, settled } from './hud';
import { attendreRepos, marquer } from './kit/foundry.mjs';

const STANCE = 'Essai posture';

test('la tuile de la posture tenue est marquée, même grisée, puis ne l’est plus', async ({
  gm,
  player,
  marque,
}, testInfo) => {
  const setStance = (mode: string) =>
    gm.evaluate(
      async ({ name, mode }) => void (await game.actors.getName(name).setMode('stance', mode)),
      { name: DEMO.character, mode },
    );
  try {
    await gm.evaluate(
      async ({ name, talent, stance }) => {
        const actor = game.actors.getName(name);
        const [parent] = await actor.createEmbeddedDocuments('Item', [talent]);
        // Comme dans les livres : la modalité est au talent, l'action a son identifiant sans tirets.
        await parent.createEmbeddedDocuments('Item', [
          {
            name: stance,
            type: 'action',
            img: 'icons/svg/shield.svg',
            system: {
              id: 'essaiposture',
              activation: { type: 'utility', cost: { type: 'act', value: 1 } },
            },
          },
        ]);
        const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
        await combatant.markActivated();
        await game.combat.setCurrentTurnFromCombatant(combatant);
      },
      {
        name: DEMO.character,
        stance: STANCE,
        talent: marquer(
          {
            name: 'Talent d’essai',
            type: 'talent',
            system: { id: 'essai-posture', modality: 'stance' },
          },
          marque,
        ),
      },
    );
    expect(await attendreRepos(gm)).toBe(true);

    await player.setViewportSize({ width: 2560, height: 1440 });
    await openTokenHud(player);
    const hud = player.locator('.extended-combat-hud');
    await settled(player);
    const tile = actionButton(hud, STANCE);
    await expect(tile).toBeVisible();
    await expect(tile).not.toHaveClass(/ceh-stance/);

    await setStance('essai-posture');
    await expect(tile).toHaveClass(/ceh-stance/);
    await expect(hud.locator('.ceh-stance')).toHaveCount(1);
    await expect(tile.locator('.ceh-stance-badge')).toBeVisible();
    await tile.hover();
    const tooltip = player.locator('.ech-tooltip');
    await expect(tooltip).toContainText('Held');
    await expect(tooltip).not.toContainText(`${MODULE_ID}.`);
    await player.mouse.move(800, 100);
    await expect(tooltip).toBeHidden();
    await expect(tile.locator('.ceh-stance-badge')).toBeVisible();
    for (const height of [1440, 758]) {
      await player.setViewportSize({ width: height * 2, height });
      await openTokenHud(player);
      await settled(player);
      await player.screenshot({ path: testInfo.outputPath(`posture-${height}.png`) });
    }

    // Plus d'action : la tuile s'éteint, la marque reste.
    await player.setViewportSize({ width: 2560, height: 1440 });
    await openTokenHud(player);
    await settled(player);
    await gm.evaluate(async (name) => {
      const scope = 'cosmere-advanced-encounters';
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      const groups = foundry.utils.deepClone(combatant.getFlag(scope, 'actionsAvailableGroups'));
      groups.find((g: any) => g.name === 'base').remaining = 0;
      await combatant.setFlag(scope, 'actionsAvailableGroups', groups);
    }, DEMO.character);
    await expect(tile).toHaveClass(/ceh-grayed/);
    await expect(tile).toHaveClass(/ceh-stance/);
    await expect(tile).toHaveCSS('opacity', '1');
    await settled(player);
    await player.screenshot({ path: testInfo.outputPath('posture-grisee.png') });

    // Dans le tiroir +N, la marque aussi.
    await player.setViewportSize({ width: 1100, height: 1080 });
    await openTokenHud(player);
    await settled(player);
    const more = hud.locator('.cosmere-cost-act1 .cosmere-more');
    await expect(more).toBeVisible();
    await more.click();
    await expect(hud.locator('.features-container.show .ceh-stance')).toHaveCount(1);
    await settled(player);
    await player.screenshot({ path: testInfo.outputPath('posture-tiroir.png') });

    // « End Stance » du système.
    await setStance('end-stance');
    await expect(hud.locator('.ceh-stance, .ceh-stance-badge')).toHaveCount(0);
  } finally {
    await gm.evaluate(
      async (name) => void (await game.actors.getName(name).unsetFlag('cosmere-rpg', 'mode')),
      DEMO.character,
    );
  }
});
