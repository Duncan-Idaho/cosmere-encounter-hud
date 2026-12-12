// Installe des modules depuis la source en ligne de Foundry, comme le fait l'humain : écran de
// configuration, liste des paquets, installation. La licence de l'instance (celle de l'atelier, au
// compte de l'humain) donne droit aux contenus premium achetés ; elle n'est jamais lue ici.
import type { Browser, Page } from '@playwright/test';
import { withoutUrls } from './content';
import { DEMO } from './demo';
import { join } from './foundry';

const TIMEOUT = 600_000;

async function launchWorld(page: Page, world: string): Promise<void> {
  await page.evaluate(async (world) => {
    await (game as any).post({ action: 'launchWorld', world });
  }, world);
}

/** Un module installé par l'adresse de son manifeste, publique (un fork, une pré-release). */
export interface ManifestModule {
  id: string;
  manifest: string;
}

/**
 * Ferme le monde ouvert (par une session MJ, la seule à le pouvoir sans mot de passe
 * d'administration), installe les modules dans leur dernière version, puis ceux donnés par manifeste
 * (le même identifiant remplace la version déjà installée), puis rouvre le monde.
 */
export async function installModules(
  browser: Browser,
  baseURL: string,
  ids: string[],
  world: string,
  byManifest: ManifestModule[] = [],
): Promise<void> {
  const { context, page } = await join(browser, baseURL, DEMO.gm);
  try {
    // Fermer pendant la migration d'un monde neuf la casserait.
    await page.waitForFunction(
      () => (game.settings as any).get('cosmere-rpg', 'latestVersion') === game.system!.version,
      null,
      { timeout: 90_000 },
    );
    await page.evaluate(() => void (game as any).shutDown());
    await page.waitForURL(/\/setup/, { timeout: 90_000 });
    await page.waitForFunction(
      () => typeof (globalThis as any).game?.getPackages === 'function' && !!game.i18n,
      null,
      { timeout: 90_000 },
    );

    page.on('console', (m) => m.text().startsWith('DIAG') && console.log(m.text()));
    page.setDefaultTimeout(TIMEOUT);
    for (const id of ids) {
      const version = await page.evaluate(async (id) => {
        const setup = game as any;
        // Le serveur interroge foundryvtt.com : au-delà du délai du client, la liste revient vide.
        let list = await setup.getPackages({ type: 'module' });
        for (let attempt = 1; list.size === 0 && attempt < 10; attempt++) {
          console.log(`DIAG liste vide, essai ${attempt + 1}`);
          list = await setup.getPackages({ type: 'module' });
        }
        console.log(`DIAG liste ${list.size}`);
        const listed = list.get(id);
        if (!listed)
          throw new Error(`${id} : absent de la liste des paquets de Foundry (réseau ?)`);
        if (listed.protected && !listed.owned) {
          throw new Error(`${id} : la licence de l'instance ne donne pas ce contenu`);
        }
        const installed = await setup.installPackage({
          type: 'module',
          id,
          manifest: listed.manifest,
          notify: false,
        });
        return installed.version as string;
      }, id);
      console.log(`Installé depuis la source : ${id} ${version}`);
    }

    for (const { id, manifest } of byManifest) {
      const version = await page.evaluate(
        async ({ id, manifest }) => {
          const installed = await (game as any).installPackage({
            type: 'module',
            id,
            manifest,
            notify: false,
          });
          return installed.version as string;
        },
        { id, manifest },
      );
      console.log(`Installé par manifeste : ${id} ${version}`);
    }

    await launchWorld(page, world);
    await page.waitForFunction(
      async () => (await (await fetch('/api/status')).json()).active,
      null,
      { timeout: 90_000, polling: 500 },
    );
  } catch (error) {
    // Sans `cause` : l'erreur d'origine garderait les adresses.
    // eslint-disable-next-line preserve-caught-error
    throw new Error(withoutUrls(error instanceof Error ? error.message : String(error)));
  } finally {
    await context.close();
  }
}
