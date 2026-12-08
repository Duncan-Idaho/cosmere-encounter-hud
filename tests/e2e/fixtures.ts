import { expect, test as base, type Page } from '@playwright/test';
import { DEMO } from './demo';
import { join, leave, type Session } from './foundry';

interface Fixtures {
  gmSession: Session;
  playerSession: Session;
  /** Page connectée en MJ. */
  gm: Page;
  /** Page connectée avec l'utilisateur joueur, propriétaire du personnage. */
  player: Page;
}

export const test = base.extend<Fixtures>({
  gmSession: async ({ browser, baseURL }, use) => {
    const session = await join(browser, baseURL!, DEMO.gm);
    await use(session);
    await leave(session);
  },
  // Le MJ d'abord : Advanced Encounters compte sur un MJ actif.
  playerSession: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // demandée pour l'ordre de connexion seulement
    const session = await join(browser, baseURL!, DEMO.player);
    await use(session);
    await leave(session);
  },
  gm: async ({ gmSession }, use) => use(gmSession.page),
  player: async ({ playerSession }, use) => use(playerSession.page),
});

export { expect };
