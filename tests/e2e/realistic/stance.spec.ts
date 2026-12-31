// Les postures des vrais talents (#174) : chacune, tenue, marque la tuile de son action, et elle seule.
import { expect, test } from '../fixtures';
import { openHud } from '../hud';
import { REALISTIC, UNIVERSE } from './demo';

test.skip(UNIVERSE !== 'stormlight', 'postures de la voie du guerrier du Handbook Stormlight');

test('chaque posture du héros marque sa tuile', async ({ gm: page }) => {
  await openHud(page, REALISTIC.hero);
  try {
    const stances = await page.evaluate((name) => {
      const known: string[] = [];
      for (const talent of game.actors.getName(name).items) {
        if (talent.type !== 'talent') continue;
        const holder = [talent, ...talent.items].find((i: any) => i.system.modality === 'stance');
        if (holder) known.push(holder.system.id);
      }
      return known;
    }, REALISTIC.hero);
    expect(stances.length).toBeGreaterThan(0);

    /** Pour chaque action marquée, tiroirs compris : le talent marqué est-il celui de la posture ? */
    const marked = (stance: string) =>
      page.evaluate((id) => {
        const bare = (text: string) => text.replaceAll('-', '');
        const main = ui.ARGON.components.main as any[];
        return main
          .flatMap((panel) => [...(panel.buttons ?? [])])
          .filter((button) => button.element?.classList.contains('ceh-stance'))
          .map((button) => bare(button.item.system.id) === bare(id));
      }, stance);

    for (const stance of stances) {
      await page.evaluate(
        async ({ name, stance }) =>
          void (await game.actors.getName(name).setMode('stance', stance)),
        { name: REALISTIC.hero, stance },
      );
      await expect.poll(() => marked(stance), { message: stance }).toEqual([true]);
    }
  } finally {
    await page.evaluate(async (name) => {
      const actor = game.actors.getName(name);
      await actor.setMode('stance', 'end-stance');
      await actor.unsetFlag('cosmere-rpg', 'mode');
    }, REALISTIC.hero);
  }
});
