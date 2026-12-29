// Paquets publiés dont les bancs ont besoin et que l'instance n'a pas : téléchargés une fois dans `.cache/`, somme
// vérifiée, puis liés. Le fork d'Advanced Encounters et le socle, eux, sont servis par l'instance.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TAR = path.join(process.env.SystemRoot ?? '', 'System32', 'tar.exe');

/** Une dépendance exigée par notre `module.json` : son manifeste (dernière release) et sa version minimale. */
export function required(id: string): { manifest: string; minimum: string } {
  const { relationships } = JSON.parse(readFileSync('module.json', 'utf8')) as {
    relationships: {
      requires: { id: string; manifest: string; compatibility: { minimum: string } }[];
    };
  };
  const found = relationships.requires.find((r) => r.id === id);
  if (!found) throw new Error(`${id} : pas exigé par module.json`);
  return { manifest: found.manifest, minimum: found.compatibility.minimum };
}

const PACKAGES = {
  quench: {
    url: 'https://github.com/Ethaks/FVTT-Quench/releases/download/v0.10.0/module.zip',
    sha256: 'd0403332fe9d28e666b2b82c280ad070c71b41cb85744c0ab879857c28d32866',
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

  // Propre à ce processus : deux bancs lancés ensemble ne se gênent pas.
  const partial = `${folder}.part-${process.pid}`;
  rmSync(partial, { recursive: true, force: true });
  mkdirSync(partial, { recursive: true });
  const archive = path.join(tmpdir(), `${path.basename(folder)}-${process.pid}.zip`);
  writeFileSync(archive, zip);
  execFileSync(TAR, ['-xf', archive, '-C', partial]);
  rmSync(archive, { force: true });
  try {
    renameSync(partial, folder);
  } catch (error) {
    // Un autre banc l'a posé entre-temps.
    if (!existsSync(folder)) throw error;
    rmSync(partial, { recursive: true, force: true });
  }
  return folder;
}

/** Quench : son zip publié contient le module dans `dist/`. */
export const fetchQuench = async (): Promise<string> =>
  path.join(await fetchPackage('quench'), 'dist');
