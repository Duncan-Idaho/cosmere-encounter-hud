// La liste des infusions du portrait (#166) : ce que seul un client Foundry montre (rendu, points d'un porteur d'autrui
// suivis, gestes).
import type { Page } from '@playwright/test';
import { DEMO, MODULE_ID } from './demo';
import { expect, test } from './fixtures';
import { openHud } from './hud';

const SOCLE = 'cosmere-enhanced-system';

/** Les infusions du personnage : une sur soi, une d'un point sur l'adversaire (qui n'est pas au joueur). */
function infuse(gm: Page) {
  return gm.evaluate(
    async ({ names, socle }) => {
      const character = game.actors.getName(names.character);
      await character.update({
        'system.resources.inv.max.override': 6,
        'system.resources.inv.max.useOverride': true,
      });
      await character.update({ 'system.resources.inv.value': 4 });
      const { infusions } = game.modules.get(socle).api;
      const adversary = game.actors.getName(names.adversary);
      const self = await infusions.infuse(character, { surge: 'grv', into: 'self' });
      const other = await infusions.infuse(character, { surge: 'adh', points: 1, into: adversary });
      if (!self.ok || !other.ok) throw new Error(JSON.stringify([self, other]));
      return { other: other.change.after.id as string };
    },
    { names: DEMO, socle: SOCLE },
  );
}

/** Finit toutes les infusions et rend l'investiture d'avant. */
function clear(gm: Page, resources: unknown) {
  return gm.evaluate(
    async ({ name, socle, resources }) => {
      const character = game.actors.getName(name);
      const { infusions } = game.modules.get(socle).api;
      for (const { id } of infusions.by(character)) await infusions.end(id);
      await character.update({ 'system.resources': resources });
    },
    { name: DEMO.character, socle: SOCLE, resources },
  );
}

test('infusions : liste, points suivis, gestes (joueur)', async ({ gm, player }, testInfo) => {
  const resources = await gm.evaluate(
    (name) => game.actors.getName(name).toObject().system.resources,
    DEMO.character,
  );
  try {
    const { other } = await infuse(gm);
    const hud = await openHud(player);
    const rows = hud.locator('.ceh-infusion');
    await expect(rows).toHaveCount(2);
    const own = rows.filter({ hasText: 'sustained by your investiture' });
    const away = rows.filter({ hasText: DEMO.adversary });
    await expect(away.locator('.ceh-infusion-state')).toHaveText('1 pt');
    await expect(away).toHaveClass(/ceh-ending/);
    await expect(own).not.toHaveClass(/ceh-ending/);
    await expect(hud.locator('.ceh-infusions')).not.toContainText(`${MODULE_ID}.`);
    // Sans action de reprise sur la fiche, le geste est grisé et dit pourquoi ; rien à réinfuser sur soi.
    await expect(away.locator('[data-ceh-gesture="recover"]')).toHaveAttribute(
      'aria-label',
      /no recovery action/,
    );
    await expect(own.locator('[data-ceh-gesture="reinfuse"]')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    for (const height of [758, 1440]) {
      await player.setViewportSize({ width: Math.round((height * 16) / 9), height });
      await openHud(player);
      await expect(rows).toHaveCount(2);
      await player.screenshot({ path: testInfo.outputPath(`infusions-${height}.png`) });
    }

    // Les points du porteur d'autrui, changés par le MJ, sans rouvrir le HUD.
    await gm.evaluate(
      async ({ id, socle }) => void (await game.modules.get(socle).api.infusions.reinfuse(id, 2)),
      { id: other, socle: SOCLE },
    );
    await expect(away.locator('.ceh-infusion-state')).toHaveText('3 pt');
    await expect(away).not.toHaveClass(/ceh-ending/);

    // Réinfuser : l'action du socle, qui ouvre sa fenêtre.
    await away.locator('[data-ceh-gesture="reinfuse"]').click();
    const offer = player.locator('.application.ces-reinfuse');
    await expect(offer).toBeVisible();
    await offer.locator('[data-action="close"]').click();
    await expect(offer).toHaveCount(0);

    await own.locator('[data-ceh-gesture="stop"]').click();
    await expect(rows).toHaveCount(1);

    // Des points seraient perdus : confirmation, puis plus aucune place prise.
    await away.locator('[data-ceh-gesture="stop"]').click();
    await player.locator('.application.dialog [data-action="yes"]').click();
    await expect(rows).toHaveCount(0);
    await expect(hud.locator('.ceh-infusions')).toHaveCount(0);
  } finally {
    await clear(gm, resources);
  }
});

test('infusions : rien sur un adversaire pour le joueur, et le réglage les coupe', async ({
  gm,
  player,
}) => {
  const id = await gm.evaluate(
    async ({ names, socle }) => {
      const adversary = game.actors.getName(names.adversary);
      const { infusions } = game.modules.get(socle).api;
      const made = await infusions.infuse(adversary, { surge: 'grv', into: 'self' });
      if (!made.ok) throw new Error(JSON.stringify(made));
      return made.change.after.id as string;
    },
    { names: DEMO, socle: SOCLE },
  );
  const setting = `${MODULE_ID}.showInfusions`;
  try {
    await gm.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.adversary);
    await expect(gm.locator('.extended-combat-hud .ceh-infusion')).toHaveCount(1);

    await player.evaluate((name) => ui.ARGON.bind(game.actors.getName(name)), DEMO.adversary);
    const name = player.locator('.extended-combat-hud .player-name');
    await expect(name).toHaveText(DEMO.adversary);
    await expect(player.locator('.extended-combat-hud .ceh-infusion')).toHaveCount(0);

    await gm.evaluate(
      ([module, key]) => game.settings.set(module, key, false),
      setting.split('.') as [string, string],
    );
    await expect(gm.locator('.extended-combat-hud .ceh-infusion')).toHaveCount(0);
  } finally {
    await gm.evaluate(
      async ({ id, socle, module }) => {
        await game.settings.set(module, 'showInfusions', true);
        await game.modules.get(socle).api.infusions.end(id);
      },
      { id, socle: SOCLE, module: MODULE_ID },
    );
  }
});
