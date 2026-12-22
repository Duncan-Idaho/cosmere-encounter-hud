import { describe, expect, it, vi } from 'vitest';
import { argonTooOld, encountersUnsupported, replaceModuleCheck } from '../src/argon/module-check';
import type { ArgonCoreHud } from '../src/types/argon';

describe('replaceModuleCheck', () => {
  it("remplace la vérification d'identifiant d'Argon", () => {
    const original = vi.fn();
    class CoreHud {
      performModuleCheck() {
        original();
      }
    }

    expect(replaceModuleCheck(CoreHud as unknown as ArgonCoreHud)).toBe(true);
    new CoreHud().performModuleCheck();

    expect(original).not.toHaveBeenCalled();
  });

  it('le signale en console quand la méthode a disparu', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    class CoreHud {}

    expect(replaceModuleCheck(CoreHud as unknown as ArgonCoreHud)).toBe(false);
    expect(replaceModuleCheck(undefined)).toBe(false);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(CoreHud.prototype).not.toHaveProperty('performModuleCheck');
    warn.mockRestore();
  });
});

describe('argonTooOld', () => {
  it('refuse Argon 4 en V14 seulement', () => {
    expect(argonTooOld(14, '4.1.2')).toBe(true);
    expect(argonTooOld(13, '4.1.2')).toBe(false);
    expect(argonTooOld(14, '5.1.0')).toBe(false);
    expect(argonTooOld(14, '6.0.4')).toBe(false);
    expect(argonTooOld(14, undefined)).toBe(false);
  });
});

describe('encountersUnsupported', () => {
  const fn = () => undefined;
  const fork = {
    registerMovement: fn,
    registerActionFilter: fn,
    getForbiddingStatus: fn,
    canStandUp: fn,
    standUp: fn,
    getSpeed: fn,
  };

  it('accepte le fork qui a toute l’API employée', () => {
    expect(encountersUnsupported({ api: fork })).toBe(false);
  });

  it('refuse l’original, un fork trop ancien et un module absent', () => {
    expect(encountersUnsupported({})).toBe(true);
    expect(encountersUnsupported({ api: { registerMovement: fn } })).toBe(true);
    expect(encountersUnsupported({ api: { ...fork, getSpeed: undefined } })).toBe(true);
    expect(encountersUnsupported(undefined)).toBe(true);
  });
});
