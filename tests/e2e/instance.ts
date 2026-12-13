// Instance Foundry de l'atelier (scripts/instance.ps1, lu dans origin/main) : lancement, port, arrêt par pid.
// Les données restent dans %LOCALAPPDATA%\foundry-atelier, jamais dans le profil Foundry de l'humain.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assertInstanceName } from './content';

const ATELIER =
  process.env.FOUNDRY_ATELIER ?? 'C:\\Users\\edoua\\gw\\projects\\foundry-atelier\\repo';
const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');

const QUENCH = {
  version: '0.10.0',
  sha256: 'd0403332fe9d28e666b2b82c280ad070c71b41cb85744c0ab879857c28d32866',
};

/** Génération de Foundry des essais : 13 (défaut) ou 14 (`E2E_FOUNDRY`, `npm run test:e2e:v14`). */
export const GENERATION = Number(process.env.E2E_FOUNDRY ?? '13');

/**
 * Paquets publiés installés à la main en V14, faute de version qui la déclare : le système et Advanced
 * Encounters (leur `maximum` est retiré dans l'instance d'essai seulement), et Argon 6 (`E2E_ARGON=6`), que
 * l'atelier n'installe pas (il installe Argon 5.1.0).
 */
const PACKAGES = {
  system: {
    url: 'https://github.com/the-metalworks/cosmere-rpg/releases/download/release-3.1.2/cosmere-rpg-release-3.1.2.zip',
    sha256: '38eefcdfee33c207168eb91bb99dad21dbd026972820059c672559de3faf9fe1',
  },
  encounters: {
    url: 'https://github.com/posadist-revolution/cosmere-advanced-encounters/releases/download/release-1.3.1/cosmere-advanced-encounters-release-1.3.1.zip',
    sha256: '685ebb6f31ac6b297de10670fb220279128541cb9c98704a4846a4afb7bdf698',
  },
  argon6: {
    url: 'https://github.com/theripper93/enhancedcombathud/releases/download/6.0.5/module.zip',
    sha256: 'f818002ee900f611c5a7765a59de8b5201f57b25fa7b1dabe93e434e37855085',
  },
} as const;

/** Argon des essais en V14 : 5 (celui de l'atelier, défaut) ou 6. */
export const ARGON =
  GENERATION >= 14 && process.env.E2E_ARGON === '6' ? 6 : GENERATION >= 14 ? 5 : 4;

/** Un nom par dossier de travail : deux worktrees peuvent jouer leurs essais en même temps. */
export const INSTANCE_NAME =
  (process.env.E2E_INSTANCE ??
    `hud-e2e-${createHash('sha256').update(process.cwd().toLowerCase()).digest('hex').slice(0, 8)}`) +
  (GENERATION === 13 ? '' : `-v${GENERATION}`);

/** Dossier de l'instance : données Foundry, journal, fiche du serveur. */
export const instanceFolder = () =>
  path.join(process.env.LOCALAPPDATA!, 'foundry-atelier', 'instances', INSTANCE_NAME);

export interface Instance {
  url: string;
  /** Arrête le serveur par son pid ; l'instance reste sur le disque pour le débogage. */
  stop(): void;
}

/** Extrait scripts/ et references.json de l'atelier dans un dossier temporaire neuf. */
function extractAtelier(): string {
  try {
    execFileSync('git', ['-C', ATELIER, 'fetch', 'origin'], { stdio: 'pipe', timeout: 60_000 });
  } catch {
    console.warn("Atelier : fetch impossible, origin/main tel qu'il est (peut-être en retard).");
  }
  const target = mkdtempSync(path.join(tmpdir(), 'foundry-atelier-'));
  const archive = path.join(target, 'atelier.tar');
  execFileSync('git', [
    '-C',
    ATELIER,
    'archive',
    '--format=tar',
    '-o',
    archive,
    'origin/main',
    'references.json',
    'scripts',
  ]);
  execFileSync(TAR, ['-xf', archive, '-C', target]);
  return target;
}

/** Télécharge Quench (une fois, somme vérifiée) et rend le dossier du module. */
export async function fetchQuench(): Promise<string> {
  const folder = path.resolve('.cache', `quench-${QUENCH.version}`);
  const moduleDir = path.join(folder, 'dist');
  if (existsSync(path.join(moduleDir, 'module.json'))) return moduleDir;

  const url = `https://github.com/Ethaks/FVTT-Quench/releases/download/v${QUENCH.version}/module.zip`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Quench : ${url} répond ${response.status}`);
  const zip = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash('sha256').update(zip).digest('hex');
  if (sha256 !== QUENCH.sha256) throw new Error(`Quench : somme SHA256 inattendue (${sha256})`);

  const partial = `${folder}.part`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  writeFileSync(path.join(partial, 'module.zip'), zip);
  execFileSync(TAR, ['-xf', path.join(partial, 'module.zip'), '-C', partial]);
  rmSync(folder, { recursive: true, force: true });
  renameSync(partial, folder);
  return moduleDir;
}

/** Télécharge un paquet publié (une fois, somme vérifiée), l'extrait dans `.cache/<nom>` et rend ce dossier. */
async function fetchPackage(name: keyof typeof PACKAGES): Promise<string> {
  const { url, sha256 } = PACKAGES[name];
  const folder = path.resolve('.cache', `${name}-${sha256.slice(0, 12)}`);
  if (existsSync(folder)) return folder;

  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name} : ${url} répond ${response.status}`);
  const zip = Buffer.from(await response.arrayBuffer());
  const actual = createHash('sha256').update(zip).digest('hex');
  if (actual !== sha256) throw new Error(`${name} : somme SHA256 inattendue (${actual})`);

  const partial = `${folder}.part`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  const archive = path.join(tmpdir(), `${path.basename(folder)}.zip`);
  writeFileSync(archive, zip);
  execFileSync(TAR, ['-xf', archive, '-C', partial]);
  rmSync(archive, { force: true });
  renameSync(partial, folder);
  return folder;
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
 * V14 : le système publié et Advanced Encounters, au manifeste ouvert. Le système est copié dans les données
 * de l'instance (l'atelier ne l'installe pas en V14), Advanced Encounters est lié (un module lié remplace la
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

function runInstanceScript(atelier: string, args: string): void {
  const script = path.join(atelier, 'scripts', 'instance.ps1');
  // -Command et non -File : -File ne sait pas passer un tableau à -Module.
  execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `[Console]::OutputEncoding = [Text.UTF8Encoding]::new(); $ErrorActionPreference = 'Stop'; & ${quote(script)} ${args}`,
    ],
    { stdio: 'inherit', timeout: 600_000 },
  );
}

/** Repart d'une instance neuve, lie les modules et démarre Foundry sur un port libre de 127.0.0.1. */
export async function startInstance(modules: string[], world = 'demo'): Promise<Instance> {
  assertInstanceName(INSTANCE_NAME);
  const atelier = extractAtelier();
  const name = `-Nom ${quote(INSTANCE_NAME)}`;
  const stop = () => {
    try {
      runInstanceScript(atelier, `arreter ${name}`);
    } finally {
      rmSync(atelier, { recursive: true, force: true });
    }
  };

  try {
    // Supprimer d'abord : le monde de démonstration est recréé à chaque lancement.
    runInstanceScript(atelier, `supprimer ${name}`);
    const linked = GENERATION === 13 ? modules : [...modules, ...(await prepareV14(world))];
    const generation = GENERATION === 13 ? '' : ` -Generation ${GENERATION}`;
    // La licence signée de l'atelier suffit ; le fichier de secrets ne sert qu'à la première activation.
    const secrets = process.env.FOUNDRY_SECRETS_FILE
      ? ` -Secrets ${quote(path.resolve(process.env.FOUNDRY_SECRETS_FILE))}`
      : '';
    const list = linked.map((dir) => quote(path.resolve(dir))).join(',');
    // Sans module à lier : l'essai de publication installe le sien par son manifeste.
    const link = list ? ` -Module ${list}` : '';
    runInstanceScript(
      atelier,
      `lancer ${name}${generation} -Monde ${quote(world)}${link}${secrets}`,
    );

    const record = path.join(instanceFolder(), 'instance.json');
    const { port } = JSON.parse(readFileSync(record, 'utf8')) as { port: number };
    return { url: `http://127.0.0.1:${port}`, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
