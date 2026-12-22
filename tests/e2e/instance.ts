// Instance Foundry propre au dépôt (tests/e2e/lanceur/instance.ps1), pour ce que le service de bancs ne fait pas :
// V14, monde laissé à l'humain (`npm run demo`), essai d'une release. Lancement, port, arrêt par pid.
// Les données restent sous la racine du lanceur (FOUNDRY_TEST_ROOT), jamais dans le profil Foundry de la machine.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assertInstanceName } from './content';
import { fetchPackage } from './packages';

const LAUNCHER = path.resolve('tests/e2e/lanceur/instance.ps1');

/** Génération de Foundry des essais : 13 (défaut) ou 14 (`E2E_FOUNDRY`, `npm run test:e2e:v14`). */
export const GENERATION = Number(process.env.E2E_FOUNDRY ?? '13');

/** Argon des essais en V14 : 5 (celui du manifeste, défaut) ou 6. */
export const ARGON =
  GENERATION >= 14 && process.env.E2E_ARGON === '6' ? 6 : GENERATION >= 14 ? 5 : 4;

/** Un nom par dossier de travail : deux worktrees peuvent jouer leurs essais en même temps. */
export const INSTANCE_NAME =
  (process.env.E2E_INSTANCE ??
    `hud-e2e-${createHash('sha256').update(process.cwd().toLowerCase()).digest('hex').slice(0, 8)}`) +
  (GENERATION === 13 ? '' : `-v${GENERATION}`);

let root: string | undefined;
/** Racine des instances, telle que le lanceur la retient. */
const testRoot = () =>
  (root ??= execFileSync('pwsh', launcherCommand('racine'), { encoding: 'utf8' }).trim());

/** Dossier de l'instance : données Foundry, journal, fiche du serveur. */
export const instanceFolder = () => path.join(testRoot(), 'instances', INSTANCE_NAME);

export interface Instance {
  url: string;
  /** Arrête le serveur par son pid ; l'instance reste sur le disque pour le débogage. */
  stop(): void;
}

/** Retire `compatibility.maximum` d'un manifeste (copie de l'instance d'essai, jamais redistribuée). */
function openManifest(file: string): void {
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    compatibility?: { maximum?: string };
  };
  delete manifest.compatibility?.maximum;
  writeFileSync(file, JSON.stringify(manifest, null, 2));
}

/**
 * V14 : le système publié et Advanced Encounters, au manifeste ouvert. C'est ici l'Advanced Encounters d'origine,
 * que le module ne prend plus en charge (#150) : le fork n'a pas été essayé en V14. Le HUD y avertit donc le MJ.
 * Le système est copié dans les données
 * de l'instance (le manifeste n'en a pas pour la V14), Advanced Encounters est lié (un module lié remplace la
 * référence de même identifiant), Argon 6 aussi sur demande. Le monde est écrit avant le lancement : la
 * création par `/setup` échoue en V14. Rend les dossiers à lier en plus.
 */
export async function prepareV14(world: string): Promise<string[]> {
  const data = path.join(instanceFolder(), 'donnees', 'Data');
  const system = path.join(data, 'systems', 'cosmere-rpg');
  mkdirSync(path.dirname(system), { recursive: true });
  cpSync(await fetchPackage('system'), system, { recursive: true });
  openManifest(path.join(system, 'system.json'));

  const encounters = await fetchPackage('encounters');
  openManifest(path.join(encounters, 'module.json'));

  const worldFolder = path.join(data, 'worlds', world);
  mkdirSync(worldFolder, { recursive: true });
  writeFileSync(
    path.join(worldFolder, 'world.json'),
    JSON.stringify({
      id: world,
      title: world,
      system: 'cosmere-rpg',
      coreVersion: '14.371',
      compatibility: { minimum: '14', verified: '14' },
    }),
  );
  return [encounters, ...(ARGON === 6 ? [await fetchPackage('argon6')] : [])];
}

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** Commande PowerShell qui appelle le lanceur ; -Command et non -File : -File ne passe pas un tableau à -Module. */
const launcherCommand = (args: string) => [
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  `[Console]::OutputEncoding = [Text.UTF8Encoding]::new(); $ErrorActionPreference = 'Stop'; & ${quote(LAUNCHER)} ${args}`,
];

function runInstanceScript(args: string): void {
  execFileSync('pwsh', launcherCommand(args), { stdio: 'inherit', timeout: 600_000 });
}

/** Repart d'une instance neuve, lie les modules et démarre Foundry sur un port libre de 127.0.0.1. */
export async function startInstance(modules: string[], world = 'demo'): Promise<Instance> {
  assertInstanceName(INSTANCE_NAME);
  const name = `-Nom ${quote(INSTANCE_NAME)}`;
  const stop = () => {
    runInstanceScript(`arreter ${name}`);
  };

  try {
    // Supprimer d'abord : le monde de démonstration est recréé à chaque lancement.
    runInstanceScript(`supprimer ${name}`);
    const linked = GENERATION === 13 ? modules : [...modules, ...(await prepareV14(world))];
    const generation = GENERATION === 13 ? '' : ` -Generation ${GENERATION}`;
    // La licence signée de la racine suffit ; le fichier de secrets ne sert qu'à la première activation.
    const secrets = process.env.FOUNDRY_SECRETS_FILE
      ? ` -Secrets ${quote(path.resolve(process.env.FOUNDRY_SECRETS_FILE))}`
      : '';
    const list = linked.map((dir) => quote(path.resolve(dir))).join(',');
    // Sans module à lier : l'essai de publication installe le sien par son manifeste.
    const link = list ? ` -Module ${list}` : '';
    // Le banc vise le fork d'Advanced Encounters (dernière release du manifeste). La V14 installe son propre
    // paquet, l'original (`prepareV14`).
    const fork = GENERATION === 13 ? ' -Fork cosmere-advanced-encounters-fork' : '';
    runInstanceScript(`lancer ${name}${generation} -Monde ${quote(world)}${link}${fork}${secrets}`);

    const record = path.join(instanceFolder(), 'instance.json');
    const { port } = JSON.parse(readFileSync(record, 'utf8')) as { port: number };
    return { url: `http://127.0.0.1:${port}`, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
