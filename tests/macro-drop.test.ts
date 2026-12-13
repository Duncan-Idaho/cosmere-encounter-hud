import { describe, expect, it, vi } from 'vitest';
import { dropMacro, firstFreeSlot, importedMacro, macroUuid } from '../src/argon/macro-drop';

describe('firstFreeSlot', () => {
  it('prend la première case libre de la barre de macros', () => {
    expect(firstFreeSlot({})).toBe(1);
    expect(firstFreeSlot({ '1': 'a', '2': 'b', '4': 'c' })).toBe(3);
  });
  it('renvoie null quand les 50 cases sont prises', () => {
    const full = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [String(i + 1), 'm']));
    expect(firstFreeSlot(full)).toBeNull();
  });
});

describe('macroUuid', () => {
  it('lit une macro déposée', () => {
    expect(macroUuid(JSON.stringify({ type: 'Macro', uuid: 'Macro.abc' }))).toBe('Macro.abc');
  });
  it('ignore le reste', () => {
    expect(macroUuid(JSON.stringify({ type: 'Item', uuid: 'Item.x' }))).toBeNull();
    expect(macroUuid('pas du JSON')).toBeNull();
    expect(macroUuid('')).toBeNull();
  });
});

describe('dropMacro', () => {
  const setup = (hotbar: Record<string, string>) => {
    const host = { hotbar, assign: vi.fn(async () => {}), open: vi.fn() };
    return host;
  };
  it('range la macro dans la première case libre puis ouvre le panneau', async () => {
    const host = setup({ '1': 'x' });
    await dropMacro({ id: 'm' }, host);
    expect(host.assign).toHaveBeenCalledWith({ id: 'm' }, 2);
    expect(host.open).toHaveBeenCalledOnce();
  });
  it('ne la range pas deux fois mais ouvre le panneau', async () => {
    const host = setup({ '3': 'm' });
    await dropMacro({ id: 'm' }, host);
    expect(host.assign).not.toHaveBeenCalled();
    expect(host.open).toHaveBeenCalledOnce();
  });
  it('sans case libre, ne fait rien', async () => {
    const host = setup(
      Object.fromEntries(Array.from({ length: 50 }, (_, i) => [String(i + 1), 'x'])),
    );
    await dropMacro({ id: 'm' }, host);
    expect(host.assign).not.toHaveBeenCalled();
    expect(host.open).not.toHaveBeenCalled();
  });
});

describe('importedMacro', () => {
  const uuid = 'Compendium.world.essai.Macro.abc';
  // Comme Foundry 14 : plus de cale `flags.core.sourceId`, seule `_stats` dit la provenance.
  const macros = [
    { id: 'autre', _stats: { compendiumSource: null } },
    { id: 'copie', _stats: { compendiumSource: uuid } },
  ];
  it('retrouve la copie déjà importée par sa source de compendium', () => {
    expect(importedMacro(macros, uuid)?.id).toBe('copie');
  });
  it('ne trouve rien pour une macro jamais importée', () => {
    expect(importedMacro(macros, 'Compendium.world.essai.Macro.xyz')).toBeUndefined();
  });
});
