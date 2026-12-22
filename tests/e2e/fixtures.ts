import { expect, type Page } from '@playwright/test';
import { DEMO, MODULE_ID, TEST_MODULE_ID } from './demo';
import { creerFixtures, type SessionBanc } from './kit/fixtures.mjs';
import { VUE } from './kit/foundry.mjs';

/** Sessions ouvertes dans ce worker, et le nombre d'erreurs déjà contrôlées de chacune. */
const checked = new Map<SessionBanc, number>();

/** Notre module, sans le module d'essai : `repos.mjs` est dans la pile des hooks de tous les modules. */
const OURS = new RegExp(`${MODULE_ID}(?!${TEST_MODULE_ID.slice(MODULE_ID.length)})`);

/** Défaut du module à corriger (#128), et lui seul : acteur nul une fois le HUD fermé. À retirer avec lui. */
const KNOWN =
  /^TypeError: Cannot read properties of null [^]*\bat (canRest|skillGroups|CosmerePortraitPanel\.getData) \(/;

async function open(session: SessionBanc): Promise<void> {
  checked.set(session, 0);
  // Les notes de version (système, Advanced Encounters) couvrent le HUD à la première connexion.
  await session.page.addStyleTag({
    content: '.application.release-notes { display: none !important; }',
  });
}

interface Fixtures {
  /** Page connectée en MJ. */
  gm: Page;
  /** Page connectée avec l'utilisateur joueur, propriétaire du personnage. */
  player: Page;
  check: void;
}

/**
 * Sessions du kit, une par worker, avec le canevas : la colonne de gauche du HUD n'existe qu'avec un jeton. Le combat du
 * monde préparé est gardé (`toutSupprimer` vide) ; le module d'essai le remet au départ (quench-module/remise.js).
 */
export const test = creerFixtures({
  mj: DEMO.gm,
  joueur: DEMO.player,
  canvas: true,
  moduleEssai: TEST_MODULE_ID,
  toutSupprimer: [],
}).extend<Fixtures, { mj: SessionBanc; joueur: SessionBanc }>({
  mj: [
    async ({ mj }, use) => {
      await open(mj);
      await use(mj);
      checked.delete(mj);
    },
    { scope: 'worker' },
  ],
  joueur: [
    async ({ joueur }, use) => {
      await open(joueur);
      await use(joueur);
      checked.delete(joueur);
    },
    { scope: 'worker' },
  ],
  gm: ({ mj }, use) => use(mj.page),
  player: ({ joueur }, use) => use(joueur.page),

  // Après chaque essai, dans chaque session ouverte : souris et fenêtre au départ, et aucune erreur de la console ne
  // vient de notre module. Une erreur levée pendant la remise à zéro qui suit est vue par l'essai suivant.
  check: [
    async ({ mj }, use) => {
      void mj;
      await use();
      const errors: string[] = [];
      for (const [session, seen] of checked) {
        const { page, erreurs, utilisateur } = session;
        await page.mouse.move(800, 100);
        await page.setViewportSize(VUE);
        errors.push(
          ...erreurs
            .slice(seen)
            .filter((error) => OURS.test(error) && !KNOWN.test(error))
            .map((error) => `${utilisateur} : ${error}`),
        );
        checked.set(session, erreurs.length);
      }
      expect(errors, 'erreurs de console venues du module').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
