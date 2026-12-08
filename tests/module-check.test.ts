import { describe, expect, it, vi } from 'vitest';
import { replaceModuleCheck } from '../src/argon/module-check';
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
