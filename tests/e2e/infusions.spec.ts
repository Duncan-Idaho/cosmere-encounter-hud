// La liste des infusions du portrait (#166) : ce que seul un client Foundry montre (rendu, points d'un porteur d'autrui
// suivis, gestes).
import type { Page } from '@playwright/test';
import { DEMO, MODULE_ID } from './demo';
import { expect, test } from './fixtures';
import { openHud } from './hud';
import { attendreRepos } from './kit/foundry.mjs';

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
      await game.settings.set(socle, 'infusionsInReach', true);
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
    // L'adversaire est à plus de 5 pieds : les gestes sont grisés et disent pourquoi ; rien à réinfuser sur soi.
    for (const gesture of ['reinfuse', 'recover']) {
      await expect(away.locator(`[data-ceh-gesture="${gesture}"]`)).toHaveAttribute(
        'aria-label',
        /out of reach/,
      );
    }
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

    // Le MJ permet d'agir hors de portée : les gestes s'ouvrent.
    await gm.evaluate((socle) => game.settings.set(socle, 'infusionsInReach', false), SOCLE);
    await openHud(player);
    // Reprendre : les points reviennent au personnage, par l'API du socle.
    await away.locator('[data-ceh-gesture="recover"]').click();
    await expect(away).toHaveCount(0);
    await expect(hud.locator('.ceh-resource[data-resource="inv"] dd')).toHaveText('5 / 6');
    await gm.evaluate(
      async ({ name, adversary, socle }) =>
        void (await game.modules.get(socle).api.infusions.infuse(game.actors.getName(name), {
          surge: 'adh',
          points: 3,
          into: game.actors.getName(adversary),
        })),
      { name: DEMO.character, adversary: DEMO.adversary, socle: SOCLE },
    );
    await expect(rows).toHaveCount(2);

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
    // Argon n'ouvre rien à qui ne le possède pas ; aucune liste dans tous les cas.
    await attendreRepos(player);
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

// Une infusion partagée (#185) : la forme que posent *Multiplicative Lightweaving* et *Group Flight* (`parent`).
test('infusions partagées : une ligne, les points une fois, un porteur arrêté seul (joueur)', async ({
  gm,
  player,
}, testInfo) => {
  const resources = await gm.evaluate(
    (name) => game.actors.getName(name).toObject().system.resources,
    DEMO.character,
  );
  try {
    await gm.evaluate(
      async ({ names, socle }) => {
        const character = game.actors.getName(names.character);
        const { infusions } = game.modules.get(socle).api;
        const made = await infusions.infuse(character, {
          surge: 'grv',
          points: 3,
          into: game.actors.getName(names.adversary),
        });
        if (!made.ok) throw new Error(JSON.stringify(made));
        for (const into of [game.actors.getName(names.boss), character]) {
          const more = await infusions.infuse(character, {
            surge: 'grv',
            into,
            parent: made.change.after.id,
          });
          if (!more.ok) throw new Error(JSON.stringify(more));
        }
      },
      { names: DEMO, socle: SOCLE },
    );
    const hud = await openHud(player);
    const row = hud.locator('.ceh-infusion');
    const targets = row.locator('.ceh-targets li');
    const labels = targets.locator('span');
    await expect(row).toHaveCount(1);
    await expect(row.locator('.ceh-infusion-state')).toHaveText('3 pt');
    await expect(row).toContainText('3 carriers');
    await expect(labels).toHaveText([DEMO.adversary, DEMO.boss, 'self']);
    // L'origine tient les points : pas d'arrêt d'elle seule.
    await expect(targets.first().locator('button')).toHaveCount(0);
    for (const height of [758, 1440]) {
      await player.setViewportSize({ width: Math.round((height * 16) / 9), height });
      await openHud(player);
      await expect(targets).toHaveCount(3);
      await player.screenshot({ path: testInfo.outputPath(`partagee-${height}.png`) });
    }

    await targets.filter({ hasText: DEMO.boss }).locator('[data-ceh-free]').click();
    await expect(labels).toHaveText([DEMO.adversary, 'self']);
    await expect(row.locator('.ceh-infusion-state')).toHaveText('3 pt');

    // Tout arrêter : la confirmation dit les porteurs et les points perdus une fois.
    await row.locator('[data-ceh-gesture="stop"]').click();
    const dialog = player.locator('.application.dialog');
    await expect(dialog).toContainText('(2)');
    await expect(dialog).toContainText('(3)');
    await dialog.locator('[data-action="yes"]').click();
    await expect(row).toHaveCount(0);
  } finally {
    await clear(gm, resources);
  }
});
