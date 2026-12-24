// Instance Foundry propre au dépôt (tests/e2e/lanceur/instance.ps1), pour ce que le service de bancs ne fait pas :
// monde laissé à l'humain (`npm run demo`), essai d'une release. Lancement, port, arrêt par pid.
// Les données restent sous la racine du lanceur (FOUNDRY_TEST_ROOT), jamais dans le profil Foundry de la machine.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { assertInstanceName } from './content';

const LAUNCHER = path.resolve('tests/e2e/lanceur/instance.ps1');

/** Un nom par dossier de travail : deux worktrees peuvent jouer leurs essais en même temps. */
export const INSTANCE_NAME =
  process.env.E2E_INSTANCE ??
  `hud-e2e-${createHash('sha256').update(process.cwd().toLowerCase()).digest('hex').slice(0, 8)}`;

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
    // La licence signée de la racine suffit ; le fichier de secrets ne sert qu'à la première activation.
    const secrets = process.env.FOUNDRY_SECRETS_FILE
      ? ` -Secrets ${quote(path.resolve(process.env.FOUNDRY_SECRETS_FILE))}`
      : '';
    const list = modules.map((dir) => quote(path.resolve(dir))).join(',');
    // Sans module à lier : l'essai de publication installe le sien par son manifeste.
    const link = list ? ` -Module ${list}` : '';
    // Le banc vise le fork d'Advanced Encounters (dernière release du manifeste).
    const fork = ' -Fork cosmere-advanced-encounters-fork';
    runInstanceScript(`lancer ${name} -Monde ${quote(world)}${link}${fork}${secrets}`);

    const record = path.join(instanceFolder(), 'instance.json');
    const { port } = JSON.parse(readFileSync(record, 'utf8')) as { port: number };
    return { url: `http://127.0.0.1:${port}`, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
