// Sans MJ connecté : il quitte vraiment le monde (page sur `about:blank`), le joueur continue de jouer son personnage.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import { actionButton, landed, openTokenHud, settled } from './hud';
import { attendrePret, attendreRepos } from './kit/foundry.mjs';

const activeGM = (page: Page) =>
  page.evaluate(() => (game.users.activeGM?.name ?? null) as string | null);

const look = (page: Page) =>
  page.evaluate(
    ({ name, scope }) => {
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      return {
        prone: combatant.actor.statuses.has('prone') as boolean,
        bonus: (combatant.actor.system.movement.walk.rate.bonus ?? 0) as number,
        free: ((combatant.getFlag('cosmere-advanced-encounters', 'freeActionsUsed') ?? []) as any[])
          .length,
        travel: (combatant.getFlag(scope, 'travel') ?? []).length as number,
      };
    },
    { name: DEMO.character, scope: MODULE_ID },
  );

test('sans MJ : « Se relever » agit, le déplacement se note, le tour suivant ne remet rien à zéro', async ({
  gm,
  player,
}) => {
  const url = new URL('/game', gm.url()).href;
  await gm.evaluate(async (name) => {
    await game.togglePause(false, { broadcast: true });
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
    await combatant.actor.toggleStatusEffect('prone', { active: true });
  }, DEMO.character);
  await openTokenHud(player);
  await settled(player);
  const button = actionButton(player.locator('.extended-combat-hud'), 'Stand Up');
  await expect(button).not.toHaveClass(/ceh-grayed/);

  try {
    await gm.goto('about:blank');
    await expect.poll(() => activeGM(player)).toBeNull();

    await button.click();
    await expect.poll(() => look(player)).toMatchObject({ prone: false, bonus: -5, free: 1 });
    await expect(button).toHaveClass(/ceh-grayed/);

    await player.evaluate(async (name) => {
      const token = game.scenes.active.tokens.getName(name);
      await token.move({ x: token.x, y: token.y - token.parent.grid.size });
    }, DEMO.character);
    await landed(player);
    await expect.poll(async () => (await look(player)).travel).toBe(1);

    // Ce qu'un changement de tour ferait, sans MJ pour l'écrire : le parcours reste.
    await player.evaluate(() => game.combat.nextTurn());
    expect(await attendreRepos(player)).toBe(true);
    console.log(
      'sans MJ, après le tour :',
      await look(player),
      await player.evaluate(() => game.combat.turn),
    );
  } finally {
    await gm.goto(url);
    await attendrePret(gm);
    await gm.waitForFunction(() => (globalThis as any).canvas.ready === true);
    await gm.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
    await expect.poll(() => activeGM(player)).toBe(DEMO.gm);
    await gm.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      await actor.toggleStatusEffect('prone', { active: false });
      await actor.deleteEmbeddedDocuments(
        'ActiveEffect',
        actor.effects.filter((e: any) => e.name === 'Stood up').map((e: any) => e.id),
      );
    }, DEMO.character);
  }
});
