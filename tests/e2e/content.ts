// Modules de règles du poste (contenu sous licence) : lus par un chemin configurable, jamais copiés
// dans le dépôt. Sans Foundry ni Playwright : vérifié par tests/content.test.ts.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

export const MODULES_DIR =
  process.env.COSMERE_MODULES ?? 'C:\\Users\\edoua\\gw\\cache\\cosmere-modules';

/** Univers connus : les modules dont le dossier porte ce nom, et ceux sans lesquels rien ne se fait. */
const UNIVERSES: Record<string, { required: string[] }> = {
  stormlight: { required: ['worldguide'] },
  mistborn: { required: ['handbook'] },
};

export interface ContentModule {
  id: string;
  folder: string;
}

export interface Scan {
  usable: ContentModule[];
  /** Copies que Foundry ne chargerait pas, avec ce qui leur manque. */
  broken: { folder: string; reason: string }[];
}

interface Manifest {
  id?: string;
  esmodules?: string[];
  scripts?: string[];
  packs?: { path: string }[];
}

/** Ce qui manque à une copie, ou son identifiant. */
function inspect(folder: string): { id: string } | { reason: string } {
  const file = path.join(folder, 'module.json');
  if (!existsSync(file)) return { reason: 'module.json absent' };
  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
  } catch {
    return { reason: 'module.json illisible' };
  }
  if (!manifest.id) return { reason: 'module.json sans identifiant' };
  for (const script of [...(manifest.esmodules ?? []), ...(manifest.scripts ?? [])]) {
    if (!existsSync(path.join(folder, script))) return { reason: `fichier absent : ${script}` };
  }
  for (const pack of manifest.packs ?? []) {
    // CURRENT : sans lui, une base LevelDB ne s'ouvre pas.
    if (!existsSync(path.join(folder, pack.path, 'CURRENT'))) {
      return { reason: `compendium incomplet : ${pack.path}` };
    }
  }
  return { id: manifest.id };
}

export function scanModules(root: string, universe: string): Scan {
  const scan: Scan = { usable: [], broken: [] };
  if (!existsSync(root)) return scan;
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.includes(universe))
    .map((entry) => entry.name)
    .sort();
  for (const name of folders) {
    const folder = path.join(root, name);
    const result = inspect(folder);
    if ('id' in result) scan.usable.push({ id: result.id, folder });
    else scan.broken.push({ folder: name, reason: result.reason });
  }
  return scan;
}

/** Les modules d'un univers, ou une erreur qui dit ce qui manque sur le poste. */
export function requireUniverse(root: string, universe: string): Scan {
  const known = UNIVERSES[universe];
  if (!known) {
    throw new Error(`univers inconnu : ${universe} (${Object.keys(UNIVERSES).join(', ')})`);
  }
  const scan = scanModules(root, universe);
  const missing = known.required.filter((part) => !scan.usable.some((m) => m.id.includes(part)));
  if (missing.length) {
    const broken = scan.broken.map((b) => `\n  ${b.folder} : ${b.reason}`).join('');
    throw new Error(
      `${universe} : module(s) ${missing.join(', ')} absent(s) ou incomplet(s) dans ${root} ` +
        `(variable COSMERE_MODULES pour un autre dossier).${broken}`,
    );
  }
  return scan;
}

/**
 * Copie les modules dans `target`, refait à neuf : Foundry écrit dans les compendiums d'un module
 * lié, la copie du poste doit rester intacte.
 */
export function stageModules(modules: ContentModule[], target: string): string[] {
  rmSync(target, { recursive: true, force: true });
  return modules.map(({ id, folder }) => {
    const copy = path.join(target, id);
    cpSync(folder, copy, { recursive: true });
    return copy;
  });
}

/** `hud-recette` est l'instance de recette de l'humain : aucun banc ne l'efface. */
export function assertInstanceName(name: string): void {
  if (name.toLowerCase() === 'hud-recette') {
    throw new Error("hud-recette est réservée à la recette de l'humain : prendre un autre nom");
  }
}
