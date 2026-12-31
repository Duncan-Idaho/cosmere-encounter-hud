// Les noms sur les boutons (#173) : entiers, sans mot coupé, aux écrans de l'issue.
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { actionButton, openTokenHud, settled } from './hud';
import { marquer } from './kit/foundry.mjs';
import { expectReadable, SCREENS } from './titles';

/** Des noms de la longueur de ceux des modules de règles. */
const LONG = [
  'Parade maîtrisée (Arme lourde)',
  'Parade maîtrisée (Arme légère)',
  'Régénération',
  'Distraction déconcertante',
];
/** Le début commun, trop long, s'efface ; ce qui les distingue reste. */
const PREFIXED = [
  'Transsubstantiation: Transformer Autrui',
  'Transsubstantiation: Transformer Soi-même',
];
const short = (name: string) => name.split(': ')[1]!;

test('aucun mot coupé, deux actions ne se lisent pas pareil, nom complet au survol', async ({
  gm,
  marque,
}, info) => {
  await gm.evaluate(
    async ({ name, names, mark }) => {
      await game.actors.getName(name).createEmbeddedDocuments(
        'Item',
        names.map((action) => ({
          name: action,
          type: 'action',
          system: { activation: { type: 'utility', cost: { type: 'rea', value: null } } },
          ...mark,
        })),
      );
    },
    { name: DEMO.character, names: [...LONG, ...PREFIXED], mark: marquer({}, marque) },
  );

  for (const screen of SCREENS) {
    await gm.setViewportSize(screen);
    await openTokenHud(gm);
    await settled(gm);
    const titles = await expectReadable(gm);
    const read = titles.map((title) => title.shown);
    expect(read).toEqual(expect.arrayContaining([...LONG, ...PREFIXED.map(short)]));
    await gm.screenshot({ path: info.outputPath(`noms-${screen.width}.png`) });
  }

  await actionButton(gm.locator('.extended-combat-hud'), short(PREFIXED[0]!)).hover();
  await expect(gm.locator('.ech-tooltip')).toContainText(PREFIXED[0]!);
});
