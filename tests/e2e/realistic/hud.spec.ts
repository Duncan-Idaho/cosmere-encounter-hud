// Le HUD sur les acteurs réalistes : il s'ouvre sans erreur, et le Radieux marche et vole.
// Les captures vont dans test-results/ (ignoré) : elles montrent du contenu sous licence.
import { expect, test as base } from '../fixtures';
import { DEMO } from '../demo';
import { join, leave, type Session } from '../foundry';
import { openHud } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';

const test = base.extend<{ seated: Session }>({
  seated: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // Advanced Encounters compte sur un MJ actif.
    const session = await join(browser, baseURL!, DEMO.player, { canvas: true });
    await use(session);
    await leave(session);
  },
});

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

/** Une image ou un son absent n'est pas une erreur du HUD. */
const real = (errors: string[]) => errors.filter((e) => !e.includes('Failed to load resource'));

test('le HUD du MJ s’ouvre sur chaque acteur', async ({ gmSession }, info) => {
  const { page, errors } = gmSession;
  const adversaries = Object.values(await findAdversaries(page)).map((a) => a.name);
  const before = real(errors).length;

  for (const name of [REALISTIC.hero, REALISTIC.radiant, ...adversaries]) {
    const hud = await openHud(page, name);
    await expect(hud.locator('.portrait-hud')).toContainText(name);
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  }
  expect(real(errors).slice(before)).toEqual([]);
});

test('le Radieux a ses grilles de marche et de vol', async ({ seated }, info) => {
  const { page } = seated;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  await page.evaluate(async (name) => {
    const token = (globalThis as any).canvas.tokens.placeables.find((t: any) => t.name === name);
    token.control({ releaseOthers: true });
    await ui.ARGON.bind(token);
  }, REALISTIC.radiant);

  for (const mode of ['walk', 'fly']) {
    await expect(
      page.locator(`.cosmere-movement .cosmere-mode[data-mode="${mode}"]`),
    ).toBeVisible();
  }
  await page.screenshot({ path: info.outputPath('radieux.png') });
});
