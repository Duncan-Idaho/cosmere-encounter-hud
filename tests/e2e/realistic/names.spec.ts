// Les noms sur les boutons des personnages réalistes (#173), Radieux ou Allomancien compris.
import { test } from '../fixtures';
import { openTokenHud, settled } from '../hud';
import { expectReadable, SCREENS } from '../titles';
import { REALISTIC, UNIVERSE } from './demo';

const POWERED = UNIVERSE === 'mistborn' ? REALISTIC.allomancer : REALISTIC.radiant;

for (const name of [REALISTIC.hero, POWERED]) {
  test(`aucun mot coupé sur les boutons : ${name}`, async ({ gm }, info) => {
    for (const screen of SCREENS) {
      await gm.setViewportSize(screen);
      await openTokenHud(gm, name);
      await settled(gm);
      await expectReadable(gm);
      await gm.screenshot({ path: info.outputPath(`noms-${screen.width}.png`) });
    }
  });
}
