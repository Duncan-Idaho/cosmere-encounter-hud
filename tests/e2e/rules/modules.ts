// Prépare, hors du dépôt, une copie des modules de règles installés sur le poste (contenu sous
// licence : rien n'en est lu ni écrit dans le dépôt). Chemin : COSMERE_MODULES_DIR.
import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const HANDBOOK_ID = 'cosmere-rpg-stormlight-handbook';
export const WORLDGUIDE_ID = 'cosmere-rpg-stormlight-worldguide';

const SOURCE = process.env.COSMERE_MODULES_DIR ?? 'C:/Users/edoua/gw/cache/cosmere-modules';

export const rulesModulesAvailable = () =>
  [HANDBOOK_ID, WORLDGUIDE_ID].every((id) => existsSync(path.join(SOURCE, id, 'packs')));

/** La copie locale peut ne pas avoir de manifeste : on en écrit un qui ne déclare que ses packs. */
function writeManifest(folder: string, id: string): void {
  const packs = readdirSync(path.join(folder, 'packs'))
    .filter((name) => readdirSync(path.join(folder, 'packs', name)).length)
    .map((name) => ({
      name,
      label: `${id} ${name}`,
      path: `packs/${name}`,
      type: 'Item',
      system: 'cosmere-rpg',
    }));
  const manifest = { id, title: id, version: '0.0.0', compatibility: { minimum: '13' }, packs };
  writeFileSync(path.join(folder, 'module.json'), JSON.stringify(manifest, null, 2));
}

/** Rend les dossiers à lier à l'instance. Foundry écrit dans les packs : jamais l'original. */
export function stageRulesModules(instance: string): string[] {
  const root = path.join(tmpdir(), `hud-rules-${instance}`);
  rmSync(root, { recursive: true, force: true });
  return [HANDBOOK_ID, WORLDGUIDE_ID].map((id) => {
    const folder = path.join(root, id);
    cpSync(path.join(SOURCE, id), folder, { recursive: true });
    if (!existsSync(path.join(folder, 'module.json'))) writeManifest(folder, id);
    return folder;
  });
}
