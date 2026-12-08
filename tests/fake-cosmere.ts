// Doublures du système Cosmere : de `CONFIG.COSMERE` et d'un acteur, ce que le tiroir en lit.
import type { CosmereConfig, CosmereSkill, CosmereSkillActor } from '../src/types/cosmere';

export const localize = (key: string) => key;

export function fakeConfig(): CosmereConfig {
  const attribute = (id: string) => ({ label: `ATTR.${id}` });
  const skill = (id: string, attributeId: string, core = true) => ({
    label: `SKILL.${id}`,
    attribute: attributeId,
    core,
  });
  return {
    attributeGroups: {
      phy: { label: 'GROUP.phy', attributes: ['str', 'spd'] },
      cog: { label: 'GROUP.cog', attributes: ['int', 'wil'] },
      spi: { label: 'GROUP.spi', attributes: ['awa', 'pre'] },
    },
    attributes: Object.fromEntries(
      ['str', 'spd', 'int', 'wil', 'awa', 'pre'].map((id) => [id, attribute(id)]),
    ),
    skills: {
      agi: skill('agi', 'spd'),
      ath: skill('ath', 'str'),
      lor: skill('lor', 'int'),
      prc: skill('prc', 'awa'),
      grv: skill('grv', 'awa', false),
      adh: skill('adh', 'pre', false),
    },
  };
}

export function fakeActor({ unlocked = [] as string[] } = {}): CosmereSkillActor {
  const skill = (rank: number, value: number, id?: string): CosmereSkill => ({
    rank,
    mod: { value },
    ...(id ? { unlocked: unlocked.includes(id) } : {}),
  });
  const attribute = (value: number, bonus = 0) => ({ value, bonus });
  return {
    system: {
      attributes: {
        str: attribute(1, 1),
        spd: attribute(2),
        int: attribute(0),
        wil: attribute(0),
        awa: attribute(1),
        pre: attribute(0),
      },
      skills: {
        agi: skill(0, 2),
        ath: skill(3, 5),
        lor: skill(1, 1),
        prc: skill(0, 1),
        grv: skill(2, 3, 'grv'),
        adh: skill(0, 0, 'adh'),
      },
    },
    powers: unlocked.map((id) => ({ system: { skill: id }, img: `powers/${id}.webp` })),
  };
}
