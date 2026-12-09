import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { fakeCoreHud } from './fake-argon';

const outDir = mkdtempSync(join(tmpdir(), 'cosmere-encounter-hud-'));

afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(outDir, { recursive: true, force: true });
});

describe('module construit', () => {
  it('se charge, remplace la vérification et garde les noms de classes', async () => {
    await build({ logLevel: 'silent', build: { outDir, emptyOutDir: true } });

    const files = [
      'module.json',
      'lang/en.json',
      'lang/fr.json',
      'templates/portrait.hbs',
      'styles/hud.css',
      'assets/icons/act1.svg',
      'assets/icons/knife.svg',
      'assets/icons/yin-yang.svg',
      'assets/icons/screaming.svg',
      'assets/icons/light-bulb.svg',
      'assets/icons/eyeball.svg',
      'assets/icons/campfire.svg',
      'README.md',
      'LICENSE',
    ];
    for (const file of files) {
      expect(existsSync(join(outDir, file)), file).toBe(true);
    }

    const coreHud = fakeCoreHud();
    const check = coreHud.prototype.performModuleCheck;
    const hooks = new Map<string, (...args: unknown[]) => void>();
    const register = (name: string, callback: (...args: unknown[]) => void) =>
      hooks.set(name, callback);
    vi.stubGlobal('Hooks', { on: register, once: register });
    vi.stubGlobal('CONFIG', { ARGON: coreHud.ARGON });
    vi.stubGlobal('game', { system: { id: 'cosmere-rpg' }, settings: { register: vi.fn() } });

    vi.stubGlobal('document', { addEventListener: vi.fn() });
    vi.stubGlobal('MutationObserver', class {});

    await import(pathToFileURL(join(outDir, 'cosmere-encounter-hud.js')).href);
    hooks.get('init')?.();
    hooks.get('argonInit')?.(coreHud);

    expect(coreHud.prototype.performModuleCheck).not.toBe(check);
    const classes = [
      coreHud.definePortraitPanel.mock.calls[0]?.[0],
      coreHud.defineDrawerPanel.mock.calls[0]?.[0],
      coreHud.defineWeaponSets.mock.calls[0]?.[0],
      ...(coreHud.defineMainPanels.mock.calls[0]?.[0] as unknown[]).filter(
        (panel) => panel !== coreHud.ARGON.PREFAB.MacroPanel,
      ),
      coreHud.defineButtonHud.mock.calls[0]?.[0],
      coreHud.defineMovementHud.mock.calls[0]?.[0],
    ] as { name: string }[];
    expect(classes.map(({ name }) => name)).toEqual([
      'CosmerePortraitPanel',
      'CosmereDrawerPanel',
      'CosmereWeaponSets',
      'CosmereTurnPanel',
      'CosmereStrikePanel',
      'CosmereActionPanelAct1',
      'CosmereActionPanelAct2',
      'CosmereActionPanelAct3',
      'CosmereActionPanelFree',
      'CosmereActionPanelReaction',
      'CosmereActionPanelSpecial',
      'CosmereRestHud',
      'CosmereMovementHud',
    ]);
  }, 60_000);
});
