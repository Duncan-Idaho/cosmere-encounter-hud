import { describe, expect, it } from 'vitest';
import manifest from '../module.json';
import en from '../lang/en.json';
import fr from '../lang/fr.json';

describe('module.json', () => {
  it('déclare identité, système, dépendances et compatibilité', () => {
    expect(manifest.id).toBe('cosmere-encounter-hud');
    expect(manifest.title).toBe('Encounter HUD – Cosmere RPG');
    expect(manifest.compatibility).toEqual({ minimum: '13', verified: '14.371' });
    expect(manifest.relationships.systems).toEqual([
      { id: 'cosmere-rpg', type: 'system', compatibility: { minimum: '3.1.2' } },
    ]);
    expect(manifest.relationships.requires.map(({ id }) => id)).toEqual([
      'enhancedcombathud',
      'cosmere-enhanced-system',
      'cosmere-advanced-encounters',
    ]);
    // Pas de `verified` dans `requires` : Foundry 13 avertirait à tort.
    expect(manifest.relationships.requires[1]).toEqual({
      id: 'cosmere-enhanced-system',
      type: 'module',
      manifest:
        'https://github.com/Duncan-Idaho/cosmere-enhanced-system/releases/latest/download/module.json',
      compatibility: { minimum: '1.0.0' },
    });
    // Le fork a l'identifiant de l'original : seuls la version et le manifeste les distinguent.
    expect(manifest.relationships.requires[2]).toEqual({
      id: 'cosmere-advanced-encounters',
      type: 'module',
      manifest:
        'https://github.com/Duncan-Idaho/cosmere-advanced-encounters/releases/download/release-1.9.0.2/module.json',
      compatibility: { minimum: '1.9.0.2' },
    });
    expect(manifest.relationships.conflicts.map(({ id }) => id)).toEqual([
      'enhancedcombathud-cosmere-rpg',
    ]);
  });

  it('avertit que le module est écrit par une IA et renvoie vers celui de boxfriend', () => {
    expect(manifest.description).toMatch(/\bAI\b/);
    expect(manifest.description).toContain('github.com/boxfriend/enhancedcombathud-cosmere');
  });

  it('déclare la feuille de style', () => {
    expect(manifest.styles).toEqual(['styles/hud.css']);
  });

  it('a les mêmes clés de traduction en anglais et en français', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });
});
