import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO, MODULE_ID } from './demo';
import type { Session } from './foundry';

const TEMPORARY = 'Personnage au repos';

async function openHud(page: Page, name: string) {
  await page.evaluate((actorName) => ui.ARGON.bind(game.actors.getName(actorName)), name);
  const portrait = page.locator('.extended-combat-hud .portrait-hud');
  await expect(portrait.locator('.player-name')).toHaveText(name);
  return portrait;
}

/** Les « valeur / max » de l'acteur, telles que le portrait doit les écrire. */
function actorValues(page: Page, name: string) {
  return page.evaluate((actorName) => {
    const { resources } = game.actors.getName(actorName).system;
    return Object.fromEntries(
      ['hea', 'foc', 'inv']
        .filter((id) => id !== 'inv' || resources.inv.max.value > 0)
        .map((id) => [id, `${resources[id].value} / ${resources[id].max.value}`]),
    );
  }, name);
}

async function expectResources(page: Page, name: string) {
  const values = await actorValues(page, name);
  const rows = page.locator('.extended-combat-hud .ceh-resource');
  await expect(rows).toHaveCount(Object.keys(values).length);
  for (const [id, text] of Object.entries(values)) {
    await expect(page.locator(`.ceh-resource[data-resource="${id}"] dd`)).toHaveText(text);
  }
}

const noModuleError = ({ errors }: Session) =>
  expect(errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);

for (const who of ['gm', 'player'] as const) {
  test(`portrait : valeurs de l'acteur, suivies après modification (${who})`, async ({
    gmSession,
    playerSession,
  }, testInfo) => {
    const session = who === 'gm' ? gmSession : playerSession;
    const { page } = session;
    const gm = gmSession.page;
    const portrait = await openHud(page, DEMO.character);
    await expectResources(page, DEMO.character);
    await expect(portrait.locator('.ceh-resource[data-resource="inv"]')).toHaveCount(0);

    const before = await gm.evaluate((name) => {
      const actor = game.actors.getName(name);
      return {
        resources: actor.toObject().system.resources,
        items: actor.items.map((item: any) => item.id as string),
        effects: actor.effects.map((effect: any) => effect.id as string),
      };
    }, DEMO.character);

    try {
      // Par le MJ : le HUD du joueur doit suivre ce qu'un autre modifie.
      await gm.evaluate(async (name) => {
        const actor = game.actors.getName(name);
        await actor.update({
          'system.resources.hea.value': 3,
          'system.resources.foc.value': 1,
          'system.resources.inv.max.override': 4,
          'system.resources.inv.max.useOverride': true,
        });
        // À part : le système remplit la ressource quand son maximum apparaît.
        await actor.update({ 'system.resources.inv.value': 2 });
        await actor.createEmbeddedDocuments('Item', [
          { type: 'path', name: 'Voie de démonstration' },
          {
            type: 'injury',
            name: 'Côte fêlée',
            system: { type: 'shallow_injury', duration: { initial: 3, remaining: 3 } },
          },
        ]);
        await actor.toggleStatusEffect('prone', { active: true });
      }, DEMO.character);

      await expectResources(page, DEMO.character);
      await expect(portrait.locator('.ceh-resource[data-resource="inv"] dd')).toHaveText('2 / 4');
      await expect(portrait.locator('.ceh-paths')).toHaveText('Voie de démonstration');
      await expect(portrait.locator('.ceh-injury-name')).toHaveText('Côte fêlée');
      await expect(portrait.locator('.ceh-injury-detail')).toContainText('3');
      await expect(portrait.locator('.effects-container .effect-icon')).toHaveCount(1);
      // Aucune clé de traduction restée telle quelle.
      await expect(portrait).not.toContainText(`${MODULE_ID}.`);
      await page.screenshot({ path: testInfo.outputPath(`portrait-${who}.png`) });

      // Une blessure modifiée sur place : Argon ne la suit pas, le module si.
      await gm.evaluate(async (name) => {
        const injury = game.actors.getName(name).items.find((i: any) => i.type === 'injury');
        await injury.update({ 'system.duration.remaining': 7 });
      }, DEMO.character);
      await expect(portrait.locator('.ceh-injury-detail')).toContainText('7');
    } finally {
      await gm.evaluate(
        async ({ name, state }) => {
          const actor = game.actors.getName(name);
          const added = (collection: any, ids: string[]) =>
            collection.map((d: any) => d.id).filter((id: string) => !ids.includes(id));
          await actor.deleteEmbeddedDocuments('Item', added(actor.items, state.items));
          await actor.deleteEmbeddedDocuments('ActiveEffect', added(actor.effects, state.effects));
          await actor.update({ 'system.resources': state.resources });
        },
        { name: DEMO.character, state: before },
      );
    }
    noModuleError(session);
  });
}

test('bouton fiche, sans bouton d’initiative', async ({ gmSession }) => {
  const { page } = gmSession;
  const portrait = await openHud(page, DEMO.character);
  // Fiche et pack d'actions ; pas de bouton d'initiative, ni de réaffichage sans action masquée.
  await expect(portrait.locator('.player-button')).toHaveCount(2);
  await expect(portrait.locator('.player-button:has(.ceh-restore-icon)')).toHaveCount(0);

  await portrait.locator('.player-button').first().click();

  await expect
    .poll(() =>
      page.evaluate((name) => game.actors.getName(name).sheet.rendered === true, DEMO.character),
    )
    .toBe(true);
  await page.evaluate((name) => game.actors.getName(name).sheet.close(), DEMO.character);
  noModuleError(gmSession);
});

test('bouton de réaffichage : seulement avec une action masquée', async ({ gmSession }) => {
  const { page } = gmSession;
  const key = 'cosmere-encounter-hud.hiddenActions';
  const before = await page.evaluate(
    (k) => game.settings.get(...(k.split('.') as [string, string])),
    key,
  );
  try {
    await page.evaluate(
      async ({ k, name }) => {
        const [scope, setting] = k.split('.');
        await game.settings.set(scope, setting, { [game.actors.getName(name).uuid]: ['absent'] });
      },
      { k: key, name: DEMO.character },
    );
    const portrait = await openHud(page, DEMO.character);
    await expect(portrait.locator('.player-button')).toHaveCount(3);
    await expect(portrait.locator('.player-button:has(.ceh-restore-icon)')).toHaveCount(1);
  } finally {
    await page.evaluate(
      async ({ k, v }) => {
        const [scope, setting] = k.split('.');
        await game.settings.set(scope, setting, v);
      },
      { k: key, v: before },
    );
  }
  noModuleError(gmSession);
});

test('repos : masqués en combat, lancés hors combat', async ({ gmSession }, testInfo) => {
  const { page } = gmSession;
  const rests = page.locator('.extended-combat-hud .button-hud-button');

  // Le personnage de démonstration est dans le combat démarré.
  await openHud(page, DEMO.character);
  await expect(rests).toHaveCount(2);
  await expect(rests.first()).toBeHidden();

  await page.evaluate(async (name) => {
    await Actor.create({
      name,
      type: 'character',
      system: { attributes: { str: { value: 2 }, wil: { value: 2 } } },
    });
    await game.actors.getName(name).update({
      'system.resources.hea.value': 1,
      'system.resources.foc.value': 0,
    });
  }, TEMPORARY);

  try {
    await openHud(page, TEMPORARY);
    await expect(rests).toHaveCount(2);
    await expect(rests.first()).toBeVisible();
    await expectResources(page, TEMPORARY);
    await page.screenshot({ path: testInfo.outputPath('repos.png') });

    // Repos court : le dialogue du système, puis le jet de récupération dans le chat.
    const messages = await page.evaluate(() => game.messages.size as number);
    await rests.nth(0).click();
    await page.locator('dialog button[data-action="continue"]').click();
    await expect.poll(() => page.evaluate(() => game.messages.size as number)).toBe(messages + 1);
    await expect(page.locator('dialog')).toHaveCount(0);

    await rests.nth(1).click();
    await page.locator('dialog button[data-action="continue"]').click();
    await expect
      .poll(() =>
        page.evaluate((name) => {
          const { hea, foc } = game.actors.getName(name).system.resources;
          return hea.value === hea.max.value && foc.value === foc.max.value && hea.value > 1;
        }, TEMPORARY),
      )
      .toBe(true);
    await expectResources(page, TEMPORARY);

    // Entre dans le combat démarré, puis en sort : les repos suivent sans rouvrir le HUD.
    const combatant = await page.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      const [created] = await game.combat.createEmbeddedDocuments('Combatant', [
        { actorId: actor.id },
      ]);
      return created.id as string;
    }, TEMPORARY);
    await expect(rests.first()).toBeHidden();
    await page.evaluate((id) => game.combat.deleteEmbeddedDocuments('Combatant', [id]), combatant);
    await expect(rests.first()).toBeVisible();
  } finally {
    await page.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      const combatants = game.combat.combatants.filter((c: any) => c.actorId === actor.id);
      await game.combat.deleteEmbeddedDocuments(
        'Combatant',
        combatants.map((c: any) => c.id),
      );
      await actor.delete();
    }, TEMPORARY);
  }
  noModuleError(gmSession);
});

for (const height of [758, 1440]) {
  test(`portrait : investiture et focalisation sans dégradé, lisibles à ${height} px de haut`, async ({
    gmSession,
  }) => {
    const { page } = gmSession;
    const original = page.viewportSize();
    try {
      await page.setViewportSize({ width: 1600, height });
      // Argon n'écoute pas le redimensionnement : on redessine le HUD avant de mesurer.
      const portrait = await openHud(page, DEMO.character);
      const block = portrait.locator('.portrait-stat-block.player-details');
      for (const bottom of [false, true]) {
        await block.evaluate((el, on) => el.classList.toggle('player-details-bottom', on), bottom);
        const mask = await block.evaluate((el) => {
          const style = getComputedStyle(el);
          return `${style.maskImage}|${style.webkitMaskImage}`;
        });
        expect(mask).toBe('none|none');
        for (const id of ['hea', 'foc']) {
          const row = portrait.locator(`.ceh-resource[data-resource="${id}"]`);
          await expect(row).toBeVisible();
          await expect(row.locator('dd')).toHaveCSS('opacity', '1');
          const box = await row.boundingBox();
          // Taille affichée (après l'échelle d'Argon) : une ligne lisible, pas écrasée.
          expect(box!.height).toBeGreaterThan(8);
        }
      }
    } finally {
      if (original) await page.setViewportSize(original);
    }
    noModuleError(gmSession);
  });
}
