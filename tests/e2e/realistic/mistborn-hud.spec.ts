// Le HUD sur les acteurs du monde Mistborn : il s'ouvre sans erreur, et l'allomancien y a ses
// actions. Les captures vont dans test-results/ (ignoré) : elles montrent du contenu sous licence.
import { expect, test } from '../fixtures';
import { actionNames, openHud, packButton, panel } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';

test.skip(UNIVERSE !== 'mistborn', 'essais du monde Mistborn');

/** Une image ou un son absent n'est pas une erreur du HUD. */
const real = (errors: string[]) => errors.filter((e) => !e.includes('Failed to load resource'));

test('le HUD du MJ s’ouvre sur chaque acteur', async ({ gmSession }, info) => {
  const { page, errors } = gmSession;
  await page.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
  const adversaries = Object.values(await findAdversaries(page)).map((a) => a.name);
  const before = real(errors).length;

  for (const name of [REALISTIC.hero, REALISTIC.allomancer, ...adversaries]) {
    const hud = await openHud(page, name);
    await expect(hud.locator('.portrait-hud')).toContainText(name);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  expect(real(errors).slice(before)).toEqual([]);
});

test('le joueur a les actions d’allomancie et les frappes de son personnage', async ({
  player,
  gm,
}, info) => {
  await player.addStyleTag({ content: '.application.release-notes { display: none !important; }' });
  const { wanted, strikes } = await gm.evaluate((name) => {
    const actions = [...game.actors.getName(name).actions] as any[];
    return {
      // Les noms viennent du monde : aucun n'est écrit ici.
      wanted: actions
        .filter((a) => /^(burn-|drink-vial$)/.test(a.system.id))
        .map((a) => a.name as string),
      strikes: actions
        .filter((a) => a.isStrikeAction && a.parent?.system.equipped)
        .map((a) => a.uuid as string),
    };
  }, REALISTIC.allomancer);
  expect(wanted.length).toBeGreaterThanOrEqual(4);
  expect(strikes.length).toBeGreaterThanOrEqual(2);

  const hud = await openHud(player, REALISTIC.allomancer);
  const shown = (await actionNames(hud, '1 action')).map((name) => name.toLowerCase());
  for (const name of wanted) {
    expect(
      shown.some((s) => s.includes(name.toLowerCase())),
      name,
    ).toBe(true);
  }
  for (const uuid of strikes) {
    await expect(panel(hud, 'Strikes').locator(`[data-uuid="${uuid}"]`)).toHaveCount(1);
  }
  await expect(packButton(hud)).toHaveCount(0);
  await player.screenshot({ path: info.outputPath('allomancien.png') });
});
