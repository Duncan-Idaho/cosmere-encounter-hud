import { describe, expect, it } from 'vitest';
import { calculation, formatModifier, rows, skillGroups } from '../src/skills/model';
import { fakeActor, fakeConfig, localize } from './fake-cosmere';

const ids = (groups: ReturnType<typeof skillGroups>) =>
  Object.fromEntries(groups.map((group) => [group.id, group.skills.map((skill) => skill.id)]));

describe('icônes', () => {
  const iconOf = (id: string) => {
    const config = fakeConfig();
    config.skills[id] = { ...config.skills.agi!, label: id };
    const actor = fakeActor();
    actor.system.skills[id] = actor.system.skills.agi!;
    const [physical] = skillGroups(actor, config, localize);
    return physical!.skills.find((skill) => skill.id === id)?.icon;
  };

  const CHOIX: Record<string, string> = {
    agi: 'ceh-icon-feather',
    ath: 'ceh-icon-strong',
    hwp: 'ceh-icon-hammer-drop',
    lwp: 'ceh-icon-stiletto',
    stl: 'ceh-icon-hidden',
    thv: 'ceh-icon-hood',
    cra: 'ceh-icon-anvil-impact',
    ded: 'ceh-icon-brain',
    dis: 'ceh-icon-meditation',
    inm: 'ceh-icon-screaming',
    lor: 'ceh-icon-open-book',
    med: 'ceh-icon-caduceus',
    dec: 'ceh-icon-drama-masks',
    ins: 'ceh-icon-light-bulb',
    lea: 'ceh-icon-flying-flag',
    prc: 'fa-eye',
    prs: 'fa-comments',
    sur: 'ceh-icon-campfire',
  };

  it("donne à chaque compétence l'icône choisie par l'humain (#72)", () => {
    for (const [id, icon] of Object.entries(CHOIX)) expect(iconOf(id), id).toBe(icon);
  });

  it('ne garde Font Awesome que pour la perception et la persuasion', () => {
    const fa = Object.keys(CHOIX).filter((id) => iconOf(id)?.startsWith('fa-'));
    expect(fa.sort()).toEqual(['prc', 'prs']);
  });
});

describe('skillGroups', () => {
  it('ne liste rien sans acteur (HUD fermé)', () => {
    expect(skillGroups(null, fakeConfig(), localize)).toEqual([]);
  });

  it('range les compétences par groupe d’attributs, dans l’ordre de la configuration', () => {
    const groups = skillGroups(fakeActor(), fakeConfig(), localize);

    expect(groups.map((group) => group.id)).toEqual(['phy', 'cog', 'spi']);
    expect(ids(groups)).toEqual({ phy: ['agi', 'ath'], cog: ['lor'], spi: ['prc'] });
    expect(groups[0]?.label).toBe('GROUP.phy');
  });

  it('trie un groupe par nom affiché', () => {
    const names: Record<string, string> = { 'SKILL.agi': 'Z', 'SKILL.ath': 'A' };

    const [physical] = skillGroups(fakeActor(), fakeConfig(), (key) => names[key] ?? key);

    expect(physical?.skills.map((skill) => skill.id)).toEqual(['ath', 'agi']);
  });

  it('masque les surges non débloquées et met les autres en dernier', () => {
    const actor = fakeActor({ unlocked: ['grv'] });

    const groups = skillGroups(actor, fakeConfig(), localize);

    expect(groups.map((group) => group.id)).toEqual(['phy', 'cog', 'spi', 'surges']);
    expect(groups.at(-1)?.skills.map((skill) => skill.id)).toEqual(['grv']);
    expect(groups.at(-1)?.label).toBe('cosmere-encounter-hud.skills.surges');
  });

  it('prend l’image du pouvoir qui débloque une surge', () => {
    const actor = fakeActor({ unlocked: ['grv'] });

    const surge = skillGroups(actor, fakeConfig(), localize).at(-1)?.skills[0];

    expect(surge?.img).toBe('powers/grv.webp');
  });

  it('donne le nom de CONFIG, le modificateur et une icône ; grise le rang 0', () => {
    const [physical] = skillGroups(fakeActor(), fakeConfig(), localize);
    const [agility, athletics] = physical!.skills;

    expect(agility).toMatchObject({ name: 'SKILL.agi', modifier: 2, untrained: true });
    expect(athletics).toMatchObject({ name: 'SKILL.ath', modifier: 5, untrained: false });
    expect(athletics?.icon).toBe('ceh-icon-strong');
    expect(athletics?.img).toBeUndefined();
  });

  it('donne une étoile à une surge sans image de pouvoir', () => {
    const actor = fakeActor({ unlocked: ['grv'] });
    actor.powers = [{ system: { skill: 'grv' }, img: 'icons/svg/item-bag.svg' }];

    const surge = skillGroups(actor, fakeConfig(), localize).at(-1)?.skills[0];

    expect(surge).toMatchObject({ icon: 'fa-star' });
    expect(surge?.img).toBeUndefined();
  });

  it('garde une compétence inconnue, avec une icône par défaut', () => {
    const config = fakeConfig();
    config.skills.xyz = { label: 'SKILL.xyz', attribute: 'str', core: true };
    const actor = fakeActor();
    actor.system.skills.xyz = { rank: 1, mod: { value: 4 } };

    const [physical] = skillGroups(actor, config, localize);

    expect(physical?.skills.find((skill) => skill.id === 'xyz')?.icon).toMatch(/^fa-/);
  });

  it('cache au rang 0 une compétence cachée tant qu’elle n’est pas acquise', () => {
    const config = fakeConfig();
    config.skills.agi!.hiddenUntilAcquired = true;
    config.skills.ath!.hiddenUntilAcquired = true;

    const [physical] = skillGroups(fakeActor(), config, localize);

    expect(physical?.skills.map((skill) => skill.id)).toEqual(['ath']);
  });

  it('ignore une compétence absente de l’acteur et un groupe vide', () => {
    const actor = fakeActor();
    delete actor.system.skills.lor;

    const groups = skillGroups(actor, fakeConfig(), localize);

    expect(groups.map((group) => group.id)).toEqual(['phy', 'spi']);
  });
});

describe('calcul', () => {
  const skill = (mod: object) => {
    const actor = fakeActor();
    actor.system.skills.ath = { rank: 3, mod: { value: 0, ...mod } };
    return skillGroups(actor, fakeConfig(), localize)[0]!.skills.find(({ id }) => id === 'ath')!;
  };

  it('détaille attribut (bonus compris) et rang', () => {
    expect(calculation(skill({ value: 5 }), localize)).toBe(
      'SKILL.ath : ATTR.str 2 + cosmere-encounter-hud.skills.rank 3 = +5',
    );
  });

  it('ajoute le bonus du modificateur', () => {
    expect(calculation(skill({ value: 7, bonus: 2 }), localize)).toBe(
      'SKILL.ath : ATTR.str 2 + cosmere-encounter-hud.skills.rank 3 + cosmere-encounter-hud.skills.bonus 2 = +7',
    );
  });

  it('écrit un bonus négatif avec un moins', () => {
    expect(calculation(skill({ value: 4, bonus: -1 }), localize)).toContain(
      ' − cosmere-encounter-hud.skills.bonus 1 = +4',
    );
  });

  it('remplace attribut et rang par la valeur forcée', () => {
    expect(calculation(skill({ value: 9, useOverride: true, override: 9 }), localize)).toBe(
      'SKILL.ath : cosmere-encounter-hud.skills.override 9 = +9',
    );
  });

  it('signe le modificateur', () => {
    expect([formatModifier(3), formatModifier(0), formatModifier(-2)]).toEqual(['+3', '+0', '-2']);
  });
});

describe('rows', () => {
  it('découpe en rangées', () => {
    expect(rows([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(rows([], 2)).toEqual([]);
  });
});

describe('icônes du module', () => {
  it('chaque icône du module a son SVG, son style et son attribution au README', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const model = readFileSync('src/skills/model.ts', 'utf8');
    const names = [...model.matchAll(/'ceh-icon-([a-z-]+)'/g)].map((match) => match[1]!);
    expect(names).toEqual(expect.arrayContaining(['meditation', 'screaming', 'light-bulb']));
    const css = readFileSync('styles/hud.css', 'utf8');
    const readme = readFileSync('README.md', 'utf8');
    for (const name of names) {
      expect(existsSync(`assets/icons/${name}.svg`), name).toBe(true);
      expect(css, name).toContain(`ceh-icon-${name}`);
      expect(readme, name).toContain(`/${name}.html`);
    }
  });
});
