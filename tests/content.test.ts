// Détection des modules de règles du poste (banc réaliste), sur des dossiers fabriqués.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assertInstanceName, requireUniverse, scanModules, stageModules } from './e2e/content';

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'content-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function file(relative: string, content = ''): void {
  const target = path.join(root, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

/** Un module complet : manifeste, script et un compendium LevelDB. */
function fakeModule(folder: string, manifest: object = {}): void {
  file(
    `${folder}/module.json`,
    JSON.stringify({
      id: folder,
      esmodules: ['index.js'],
      packs: [{ name: 'a', path: 'packs/a' }],
      ...manifest,
    }),
  );
  file(`${folder}/index.js`);
  file(`${folder}/packs/a/CURRENT`);
}

describe('scanModules', () => {
  it("garde les modules complets de l'univers demandé", () => {
    fakeModule('x-stormlight-worldguide');
    fakeModule('x-mistborn-handbook');
    const scan = scanModules(root, 'stormlight');
    expect(scan.usable.map((m) => m.id)).toEqual(['x-stormlight-worldguide']);
    expect(scan.broken).toEqual([]);
  });

  it('écarte une copie sans module.json', () => {
    file('x-stormlight-handbook/packs/a/CURRENT');
    const scan = scanModules(root, 'stormlight');
    expect(scan.usable).toEqual([]);
    expect(scan.broken).toEqual([
      { folder: 'x-stormlight-handbook', reason: 'module.json absent' },
    ]);
  });

  it('écarte un manifeste illisible', () => {
    file('x-stormlight-handbook/module.json', '{');
    expect(scanModules(root, 'stormlight').broken[0]?.reason).toBe('module.json illisible');
  });

  it('écarte un script ou un compendium manquant', () => {
    fakeModule('a-stormlight', { esmodules: ['absent.js'] });
    fakeModule('b-stormlight', { packs: [{ name: 'b', path: 'packs/b' }] });
    expect(scanModules(root, 'stormlight').broken).toEqual([
      { folder: 'a-stormlight', reason: 'fichier absent : absent.js' },
      { folder: 'b-stormlight', reason: 'compendium incomplet : packs/b' },
    ]);
  });

  it('rend deux listes vides sans le dossier des modules', () => {
    expect(scanModules(path.join(root, 'absent'), 'stormlight')).toEqual({
      usable: [],
      broken: [],
    });
  });
});

describe('requireUniverse', () => {
  it('exige le World Guide pour Stormlight', () => {
    fakeModule('x-stormlight-handbook');
    expect(() => requireUniverse(root, 'stormlight')).toThrow(/worldguide/);
    fakeModule('x-stormlight-worldguide');
    expect(requireUniverse(root, 'stormlight').usable).toHaveLength(2);
  });

  it('dit où chercher quand un univers manque', () => {
    expect(() => requireUniverse(root, 'mistborn')).toThrow(/mistborn.*COSMERE_MODULES/s);
  });

  it('refuse un univers inconnu', () => {
    expect(() => requireUniverse(root, 'roshar')).toThrow(/univers inconnu/);
  });
});

describe('stageModules', () => {
  it('copie les modules à neuf, sans toucher à la source', () => {
    fakeModule('x-stormlight-worldguide');
    const target = path.join(root, 'copie');
    file('copie/reste.txt');
    const [staged] = stageModules(scanModules(root, 'stormlight').usable, target);
    expect(staged).toBe(path.join(target, 'x-stormlight-worldguide'));
    expect(existsSync(path.join(staged!, 'packs', 'a', 'CURRENT'))).toBe(true);
    expect(existsSync(path.join(target, 'reste.txt'))).toBe(false);
  });
});

describe('assertInstanceName', () => {
  it("refuse l'instance de recette de l'humain", () => {
    expect(() => assertInstanceName('hud-recette')).toThrow(/hud-recette/);
    expect(() => assertInstanceName('HUD-Recette')).toThrow();
    expect(() => assertInstanceName('hud-demo')).not.toThrow();
  });
});
