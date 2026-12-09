import { describe, expect, it } from 'vitest';
import { damageRollData, resolveDamage } from '../src/actions/formula';

const actor = {
  getRollData: () => ({ scalar: { damage: { unarmed: '1d4' } } }),
  system: {
    skills: { ath: { rank: 2, mod: { bonus: 1 } } },
    attributes: { str: { value: 3, bonus: 1 } },
  },
};
const replace = (
  formula: string,
  data: Record<string, unknown>,
  { missing }: { missing: string },
) =>
  formula.replace(/@([\w.]+)/g, (_, path: string) => {
    const value = path
      .split('.')
      .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], data);
    return value === undefined ? missing : String(value);
  });

describe('damageRollData', () => {
  it('calcule @mod comme le système : rang + bonus de compétence + attribut + bonus', () => {
    const data = damageRollData(actor, { resolvedSkill: 'ath', resolvedAttribute: 'str' });
    expect(data).toMatchObject({ mod: 7, attribute: 3, skill: { rank: 2, mod: 7, id: 'ath' } });
  });

  it('vaut zéro sans compétence ni attribut', () => {
    expect(damageRollData(actor, {})).toMatchObject({ mod: 0, attribute: 0 });
  });
});

describe('resolveDamage', () => {
  it('remplace les @… et laisse 0 pour ce qui manque', () => {
    const damage = { formula: '@scalar.damage.unarmed + @mod + @inconnu', resolvedSkill: 'ath' };
    expect(resolveDamage(damage, actor, replace)).toBe('1d4 + 3 + 0');
  });

  it('ne rend rien sans formule', () => {
    expect(resolveDamage({ formula: null }, actor, replace)).toBe('');
    expect(resolveDamage(undefined, actor, replace)).toBe('');
  });
});
