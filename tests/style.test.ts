import { describe, expect, it } from 'vitest';
import { isCompact, isOnboardingDialog, keepClassic, type StyleSettings } from '../src/argon/style';

function settings(
  values: Record<string, unknown>,
): StyleSettings & { values: Record<string, unknown> } {
  return {
    values,
    has: (key) => key in values,
    get: (key) => values[key],
    set: async (key, value) => {
      values[key] = value;
    },
  };
}

describe('style compact d’Argon 6', () => {
  it('se reconnaît au réglage, absent avant Argon 6', () => {
    expect(isCompact(settings({ 'enhancedcombathud.hudStyle': 'fantasy' }))).toBe(true);
    expect(isCompact(settings({ 'enhancedcombathud.hudStyle': 'classic' }))).toBe(false);
    expect(isCompact(settings({}))).toBe(false);
  });

  it('est remplacé par le classique chez le MJ, accueil marqué comme vu', async () => {
    const s = settings({
      'enhancedcombathud.hudStyle': 'fantasy',
      'enhancedcombathud.styleOnboarding': false,
    });
    expect(await keepClassic(s, true)).toBe(true);
    expect(s.values).toEqual({
      'enhancedcombathud.hudStyle': 'classic',
      'enhancedcombathud.styleOnboarding': true,
    });
  });

  it('ne change rien chez un joueur, ni en classique, ni avant Argon 6', async () => {
    const compact = settings({ 'enhancedcombathud.hudStyle': 'fantasy' });
    expect(await keepClassic(compact, false)).toBe(false);
    expect(compact.values['enhancedcombathud.hudStyle']).toBe('fantasy');

    const classic = settings({
      'enhancedcombathud.hudStyle': 'classic',
      'enhancedcombathud.styleOnboarding': true,
    });
    expect(await keepClassic(classic, true)).toBe(false);

    const argon5 = settings({});
    expect(await keepClassic(argon5, true)).toBe(false);
    expect(argon5.values).toEqual({});
  });

  it('reconnaît le dialogue d’accueil à sa classe', () => {
    expect(isOnboardingDialog({ options: { classes: ['ech-onboarding'] } })).toBe(true);
    expect(isOnboardingDialog({ options: { classes: ['dialog'] } })).toBe(false);
    expect(isOnboardingDialog({})).toBe(false);
  });
});
