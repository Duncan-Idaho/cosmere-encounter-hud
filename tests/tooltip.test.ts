import { describe, expect, it } from 'vitest';
import { actionTooltipData } from '../src/actions/tooltip';
import { fakeAction } from './fake-action';

const context = {
  localize: (key: string) => `[${key}]`,
  escape: (text: string) => text.replaceAll('<', '&lt;'),
  resolveDamage: ({ formula }: { formula?: string | null }) => (formula ?? '').replace('@mod', '3'),
  enrich: async (html: string) => `enrichi:${html}`,
  config: {
    skills: { ath: { label: 'Athlétisme' } },
    damageTypes: { impact: { label: 'Contondant' } },
    resources: { foc: { label: 'Focalisation' } },
  },
};

describe('actionTooltipData', () => {
  it('échappe le nom, donne le coût et la description enrichie', async () => {
    const action = fakeAction({
      name: '<b>',
      cost: { type: 'rea', value: null },
      system: { description: { value: '<p>@UUID</p>', short: '' } },
    });

    await expect(actionTooltipData(action, context)).resolves.toEqual({
      title: '&lt;b>',
      subtitle: '[COSMERE.Actor.ActionCosts.Reaction]',
      description: 'enrichi:<p>@UUID</p>',
      details: [],
    });
  });

  it('détaille test, dégâts, utilisations et ressources consommées', async () => {
    const action = fakeAction({
      system: {
        activation: {
          type: 'skill_test',
          cost: { type: 'act', value: 1 },
          consumption: [{ type: 'resource', resource: 'foc', value: { min: 1, max: 1 } }],
        },
        skillTest: { skill: 'ath' },
        damage: { formula: '1d6 + @mod', type: 'impact' },
        resources: { uses: { value: 1, max: 3 } },
      },
    });

    const { details } = await actionTooltipData(action, context);

    expect(details).toEqual([
      { label: 'cosmere-encounter-hud.tooltip.test', value: '[Athlétisme]' },
      { label: 'cosmere-encounter-hud.tooltip.damage', value: '1d6 + 3 [Contondant]' },
      { label: 'cosmere-encounter-hud.tooltip.uses', value: '1 / 3' },
      { label: 'cosmere-encounter-hud.tooltip.consumes', value: '1 [Focalisation]' },
    ]);
  });
});
