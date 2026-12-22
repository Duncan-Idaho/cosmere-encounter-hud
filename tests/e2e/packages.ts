// Paquets publiés dont les bancs ont besoin et que l'instance n'a pas : téléchargés une fois dans `.cache/`, somme
// vérifiée, puis liés.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TAR = path.join(process.env.SystemRoot ?? '', 'System32', 'tar.exe');

/** Advanced Encounters visé par les bancs : la dernière release du fork. */
export const FORK_VERSION = '1.3.1.19';

const PACKAGES = {
  quench: {
    url: 'https://github.com/Ethaks/FVTT-Quench/releases/download/v0.10.0/module.zip',
    sha256: 'd0403332fe9d28e666b2b82c280ad070c71b41cb85744c0ab879857c28d32866',
  },
  fork: {
    url: `https://github.com/Duncan-Idaho/cosmere-advanced-encounters/releases/download/release-${FORK_VERSION}/cosmere-advanced-encounters-release-${FORK_VERSION}.zip`,
    sha256: 'b542e176558a6f650deb5f5040c6147832229b644c9be098aaf6a70c43855cea',
  },
  // V14 seulement, faute de version qui la déclare : le système et l'Advanced Encounters d'origine (leur `maximum` est retiré
  // dans l'instance d'essai), et Argon 6 (`E2E_ARGON=6`), que le manifeste du lanceur n'installe pas.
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

/** Télécharge un paquet (une fois, somme vérifiée), l'extrait sous `.cache/` et rend son dossier. */
export async function fetchPackage(name: keyof typeof PACKAGES): Promise<string> {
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
  const archive = path.join(tmpdir(), `${path.basename(folder)}-${process.pid}.zip`);
  writeFileSync(archive, zip);
  execFileSync(TAR, ['-xf', archive, '-C', partial]);
  rmSync(archive, { force: true });
  renameSync(partial, folder);
  return folder;
}

/** Quench : son zip publié contient le module dans `dist/`. */
export const fetchQuench = async (): Promise<string> =>
  path.join(await fetchPackage('quench'), 'dist');
