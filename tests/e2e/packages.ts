// Paquets publiés dont les bancs ont besoin et que l'instance n'a pas : téléchargés une fois dans `.cache/`, somme
// vérifiée, puis liés.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TAR = path.join(process.env.SystemRoot ?? '', 'System32', 'tar.exe');

/** Advanced Encounters visé par les bancs : la dernière release du fork. */
export const FORK_VERSION = '1.9.0.2';
/** Le socle visé : la dernière release de Cosmere Enhanced System. */
export const CES_VERSION = '1.0.0';

const PACKAGES = {
  quench: {
    url: 'https://github.com/Ethaks/FVTT-Quench/releases/download/v0.10.0/module.zip',
    sha256: 'd0403332fe9d28e666b2b82c280ad070c71b41cb85744c0ab879857c28d32866',
  },
  fork: {
    url: `https://github.com/Duncan-Idaho/cosmere-advanced-encounters/releases/download/release-${FORK_VERSION}/cosmere-advanced-encounters-release-${FORK_VERSION}.zip`,
    sha256: 'c29fa5209015cbc9b1e7576a3f3491063e1509badacf744c7e465ee8b46f59b1',
  },
  ces: {
    url: `https://github.com/Duncan-Idaho/cosmere-enhanced-system/releases/download/v${CES_VERSION}/module.zip`,
    sha256: '5ce6d1543844644c939e28d3ccead4b75b3ecc9d96856c9fcb30312e37fadd08',
  },
  // V14 seulement, avec `E2E_ARGON=6` : l'instance du service a Argon 5.
  argon6: {
    url: 'https://github.com/theripper93/enhancedcombathud/releases/download/6.0.9/module.zip',
    sha256: '5f64565d2e765cb82f21b607b53ccafabc4856c7e983c4acaa019a1bcf0a11a5',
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

/**
 * Une copie neuve du socle par génération de Foundry : Foundry écrit dans son compendium, et partagée entre la 13 et la
 * 14, elle perd ses effets.
 */
export async function fetchCes(generation: string): Promise<string> {
  const source = await fetchPackage('ces');
  const copy = path.resolve('.cache', `ces-g${generation}`);
  rmSync(copy, { recursive: true, force: true });
  cpSync(source, copy, { recursive: true });
  return copy;
}
