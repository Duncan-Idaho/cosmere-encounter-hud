// Prépare, hors du dépôt, une copie des modules de règles installés sur le poste (contenu sous
// licence : rien n'en est lu ni écrit dans le dépôt). Chemin : COSMERE_MODULES_DIR.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const HANDBOOK_ID = 'cosmere-rpg-stormlight-handbook';
export const WORLDGUIDE_ID = 'cosmere-rpg-stormlight-worldguide';

const SOURCE = process.env.COSMERE_MODULES_DIR ?? 'C:/Users/edoua/gw/cache/cosmere-modules';

export const rulesModulesAvailable = () =>
  [HANDBOOK_ID, WORLDGUIDE_ID].every((id) => existsSync(path.join(SOURCE, id, 'module.json')));

/** Rend les dossiers à lier à l'instance. Foundry écrit dans les packs : jamais l'original. */
export function stageRulesModules(instance: string): string[] {
  const root = path.join(tmpdir(), `hud-rules-${instance}`);
  rmSync(root, { recursive: true, force: true });
  return [HANDBOOK_ID, WORLDGUIDE_ID].map((id) => {
    const folder = path.join(root, id);
    cpSync(path.join(SOURCE, id), folder, { recursive: true });
    return folder;
  });
}
