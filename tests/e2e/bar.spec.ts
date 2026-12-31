// La barre d'actions (#27) : ordre des panneaux, boutons directs, +N avant la saisie de
// conversation ou la barre latérale, aux tailles d'écran de l'étude (#26).
// Avec canvas : la colonne de gauche, qui n'existe qu'avec un jeton, avance le début de la barre.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { DEMO } from './demo';
import { marquer } from './kit/foundry.mjs';
import { actionNames, openHud, openTokenHud, packButton, panel, settled } from './hud';

const SCREENS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];
/** `auto` : réglage par défaut d'Argon (hauteur / 2000) ; sinon l'échelle manuelle. */
const SCALES = ['auto', 0.5] as const;
/** Actions ajoutées pour remplir la barre, par coût. */
const EXTRA = [
  { type: 'act', value: 1, count: 14 },
  { type: 'act', value: 2, count: 5 },
  { type: 'act', value: 3, count: 2 },
  { type: 'fre', value: null, count: 3 },
  { type: 'rea', value: null, count: 4 },
];

async function addActions(gm: Page, marque: string): Promise<void> {
  await gm.evaluate(
    async ({ name, extra, mark }) => {
      const data = extra.flatMap(({ type, value, count }) =>
        Array.from({ length: count }, (_, i) => ({
          name: `Essai ${type}${value ?? ''} ${String(i).padStart(2, '0')}`,
          type: 'action',
          system: { activation: { type: 'utility', cost: { type, value } } },
          ...mark,
        })),
      );
      await game.actors.getName(name).createEmbeddedDocuments('Item', data);
    },
    { name: DEMO.character, extra: EXTRA, mark: marquer({}, marque) },
  );
}

/** Ce que la barre affiche, en pixels d'écran. */
function measure(page: Page) {
  return page.evaluate(() => {
    const hud = document.querySelector<HTMLElement>('.extended-combat-hud')!;
    const box = (element: Element) => element.getBoundingClientRect();
    const panels = [...hud.querySelectorAll<HTMLElement>('.action-hud > .actions-container')]
      .filter((element) => element.offsetWidth)
      .map((element) => ({ title: element.dataset.title!, rect: box(element) }));
    const obstacles = ['#chat-notifications #chat-message', '#sidebar'].flatMap((selector) => {
      const element = document.querySelector<HTMLElement>(selector);
      const rect = element && element.offsetWidth ? box(element) : null;
      return rect && rect.left > box(hud).left + 100 ? [rect.left] : [];
    });
    const small = hud.querySelector('.cosmere-cost-act1 .cosmere-column > *');
    // Tout bouton de la barre qui se range en colonne carrée : petits, grands, frappes, macro.
    const squares = [
      ...hud.querySelectorAll<HTMLElement>(
        '.action-hud .cosmere-square > .action-element:not(.hidden), .action-hud .cosmere-macro-panel > .action-element',
      ),
    ].map((element) => {
      const { width, height } = box(element);
      return {
        panel: element.closest<HTMLElement>('.actions-container')?.dataset.title ?? '',
        width,
        height,
        // Rien de tronqué : le contenu tient dans le bouton, et le bouton dans son panneau.
        clipped: element.scrollWidth > element.clientWidth + 1,
        outside: element.getBoundingClientRect().right > box(element.parentElement!).right + 1,
      };
    });
    // Colonne de petits boutons avec un seul bouton : il est en bas, le vide au-dessus.
    const lonely = [
      ...hud.querySelectorAll<HTMLElement>('.action-hud .cosmere-square.cosmere-small'),
    ]
      .filter(
        (column) => column.querySelectorAll(':scope > .action-element:not(.hidden)').length === 1,
      )
      .map((column) => {
        const button = column.querySelector<HTMLElement>(':scope > .action-element:not(.hidden)')!;
        return Math.abs(box(column).bottom - box(button).bottom) <= 1;
      });
    const glyph = (selector: string, pseudo: '::before' | null) => {
      const element = hud.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element, pseudo);
      return { font: style.fontFamily, content: style.content, text: element.textContent };
    };
    const columns = [...hud.querySelectorAll('.cosmere-cost-panel')].map(
      (element) => element.querySelectorAll('.cosmere-column').length,
    );
    return {
      columns,
      widths: Object.fromEntries(panels.map((p) => [p.title, Math.round(p.rect.width)])),
      start: Math.round(panels[0]!.rect.left),
      titles: panels.map((p) => p.title),
      end: Math.max(...panels.map((p) => p.rect.right)),
      limit: Math.min(window.innerWidth, ...obstacles),
      squares,
      lonely,
      glyphs: {
        act1: glyph('.cosmere-cost-panel.cosmere-cost-act1', '::before'),
        reaction: glyph('.cosmere-cost-panel.cosmere-cost-reaction', '::before'),
        arrow: glyph('.cosmere-glyph-action', null),
      },
      small: small ? { width: box(small).width, height: box(small).height } : null,
      more: hud.querySelectorAll('.action-hud .cosmere-more').length,
      scale: Number(/scale\(([\d.]+)\)/.exec(hud.style.transform)![1]),
    };
  });
}

test('le tour en début de barre, des boutons directs et le coût une seule fois', async ({ gm }) => {
  const hud = await openHud(gm);

  const { titles } = await measure(gm);
  expect(titles[0]).toBe('Turn');
  expect(titles[1]).toBe('Strikes');
  expect(titles.at(-1)).toBe('Macro');
  await expect(panel(hud, '1 action').locator('.item-button').first()).toBeVisible();
  // Le titre du panneau est un glyphe ; le libellé du coût n'est repris sur aucun bouton.
  await expect(
    panel(hud, '1 action').locator('.action-element', { hasText: '1 action' }),
  ).toHaveCount(0);
  const glyphs = (await measure(gm)).glyphs;
  // Les glyphes sont ceux de la police du système, pas des images du module.
  for (const [glyph, text] of [
    [glyphs.act1, '1'],
    [glyphs.reaction, 'r'],
  ] as const) {
    expect(glyph!.font).toContain('Cosmere Dingbats');
    expect(glyph!.content).toBe(`"${text}"`);
  }
  const column = hud.locator('.cosmere-turn-panel .cosmere-column');
  await expect(column).toHaveCount(1);
  // Le personnage de démonstration a son pack.
  await expect(packButton(hud)).toHaveCount(0);
});

test('le petit bouton pack, à côté de la valise, sur un acteur sans pack', async ({
  gm,
}, testInfo) => {
  const hud = await openHud(gm, DEMO.adversary);

  const [suitcase, pack] = await Promise.all([
    hud.locator('.player-button').first().boundingBox(),
    packButton(hud).boundingBox(),
  ]);
  expect(pack!.x).toBeGreaterThanOrEqual(suitcase!.x + suitcase!.width - 1);
  // Même hauteur que le bouton de la fiche.
  expect(pack!.height).toBeCloseTo(suitcase!.height, 0);
  await gm.screenshot({ path: testInfo.outputPath('pack.png') });
});

test('rien ne passe sous la saisie ni la barre latérale, aux tailles de l’étude', async ({
  gm,
  marque,
}, testInfo) => {
  await addActions(gm, marque);
  const report: object[] = [];
  try {
    await openTokenHud(gm);
    for (const screen of SCREENS) {
      await gm.setViewportSize(screen);
      for (const scale of SCALES) {
        for (const expanded of [false, true]) {
          await gm.evaluate(
            async ({ scale, expanded }) => {
              ui.sidebar.toggleExpanded(expanded);
              await game.settings.set('enhancedcombathud', 'autoScale', scale === 'auto');
              if (scale !== 'auto') await game.settings.set('enhancedcombathud', 'scale', scale);
              // Argon n'écoute pas le redimensionnement : le HUD se redessine à la main.
              ui.ARGON.setPosition();
              ui.ARGON.refresh();
            },
            { scale, expanded },
          );
          const label = `${screen.width}x${screen.height}-${scale}-${expanded ? 'depliee' : 'repliee'}`;
          await settled(gm);
          const m = await measure(gm);
          report.push({ label, ...m });
          console.log(label, JSON.stringify(m));
          // Rien ne dépasse, sauf quand une colonne par panneau, le minimum, ne tient déjà pas.
          const minimum = m.columns.every((count) => count === 1);
          if (!minimum) expect(m.end, label).toBeLessThanOrEqual(m.limit + 0.5);
          // La taille affichée suit l'échelle d'Argon : des boutons carrés, 100 px ou 250 (2,5 ×).
          expect(m.small!.width).toBeCloseTo(100 * m.scale, 0);
          expect(m.small!.height).toBeCloseTo(100 * m.scale, 0);
          // La flèche d'action de la colonne de gauche vient aussi de la police du système.
          expect(m.glyphs.arrow!.font, label).toContain('Cosmere Dingbats');
          expect(m.glyphs.arrow!.text, label).toBe('1');
          expect(m.squares.length, label).toBeGreaterThan(0);
          // Recette 3 : un bouton seul dans sa colonne est en bas.
          expect(m.lonely.every(Boolean), `${label} bouton seul en bas`).toBe(true);
          for (const square of m.squares) {
            const large = square.width > 150 * m.scale;
            const side = (large ? 250 : 100) * m.scale;
            expect(square.width, `${label} ${square.panel}`).toBeCloseTo(side, 0);
            expect(square.height, `${label} ${square.panel}`).toBeCloseTo(side, 0);
            expect(square.outside, `${label} ${square.panel}`).toBe(false);
          }
          // Un panneau n'a pas deux tailles de boutons, et le petit reste petit sans place.
          const sizes = new Map<string, Set<boolean>>();
          for (const { panel, width } of m.squares) {
            sizes.set(panel, (sizes.get(panel) ?? new Set()).add(width > 150 * m.scale));
          }
          for (const [name, kinds] of sizes) expect(kinds.size, `${label} ${name}`).toBe(1);
          await gm.screenshot({ path: testInfo.outputPath(`barre-${label}.png`) });
        }
      }
    }

    // Les actions qui ne tiennent pas restent accessibles par +N, sans en perdre.
    await gm.setViewportSize(SCREENS[0]!);
    await gm.evaluate(() => {
      ui.sidebar.toggleExpanded(true);
      ui.ARGON.setPosition();
      ui.ARGON.refresh();
    });
    const hud = gm.locator('.extended-combat-hud');
    await expect.poll(async () => (await measure(gm)).more).toBeGreaterThan(0);
    const names = await actionNames(hud, '1 action');
    expect(names.filter((name) => name.startsWith('Essai act1'))).toHaveLength(14);
    await panel(hud, '1 action').locator('.cosmere-more').click();
    await settled(gm);
    await gm.screenshot({ path: testInfo.outputPath('barre-plus-ouvert.png') });
  } finally {
    await testInfo.attach('mesures', {
      body: JSON.stringify(report, null, 2),
      contentType: 'application/json',
    });
  }
});

test('le bouton macro est petit et carré dès le rendu, sans animation entre deux personnages', async ({
  gm,
}) => {
  await openHud(gm);
  const macro = gm.locator('.extended-combat-hud .cosmere-macro-panel > .action-element');
  await settled(gm);
  const sample = () => macro.evaluate((el) => `${el.getBoundingClientRect().width}`);
  const before = await sample();
  // Un autre personnage, puis le premier : la largeur ne doit jamais changer, même à l'instant du rendu.
  await gm.evaluate(() => {
    const seen = ((globalThis as any).macroWidths = new Set<number>());
    const observer = ((globalThis as any).macroObserver = new MutationObserver(() => {
      const el = document.querySelector(
        '.extended-combat-hud .cosmere-macro-panel > .action-element',
      );
      if (el) seen.add(Math.round(el.getBoundingClientRect().width * 100));
    }));
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
  });
  for (const name of [DEMO.adversary, DEMO.character]) {
    await openHud(gm, name);
    await settled(gm);
  }
  const widths = await gm.evaluate(() => {
    (globalThis as any).macroObserver.disconnect();
    return [...((globalThis as any).macroWidths as Set<number>)];
  });
  expect(widths.length).toBeLessThanOrEqual(1);
  expect(Number(await sample())).toBeCloseTo(Number(before), 0);
  const box = await macro.boundingBox();
  expect(box!.width).toBeCloseTo(box!.height, 0);
});

/** Les boutons payants de la barre (frappes, actions à une action et plus), hors tiroir, selon leur aspect. */
const paidButtons = (page: Page) =>
  page.evaluate(() => {
    const names = { grayed: [] as string[], lit: [] as string[] };
    const paid = ['.cosmere-cost-act1', '.cosmere-cost-act2', '.cosmere-cost-act3'];
    for (const element of document.querySelectorAll<HTMLElement>(
      ['[data-title="Strikes"]', ...paid]
        .map((panel) => `.extended-combat-hud ${panel} .item-button`)
        .join(),
    )) {
      const name = element.querySelector('.action-element-title')?.textContent?.trim() ?? '';
      names[element.classList.contains('ceh-grayed') ? 'grayed' : 'lit'].push(name);
    }
    return names;
  });

const setRemaining = (gm: Page, remaining: number) =>
  gm.evaluate(
    async ({ name, remaining }) => {
      const scope = 'cosmere-advanced-encounters';
      const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
      const groups = foundry.utils.deepClone(combatant.getFlag(scope, 'actionsAvailableGroups'));
      groups.find((g: any) => g.name === 'base').remaining = remaining;
      await combatant.setFlag(scope, 'actionsAvailableGroups', groups);
    },
    { name: DEMO.character, remaining },
  );

test('les actions revenues du tiroir +N suivent encore les actions restantes', async ({ gm }) => {
  await gm.evaluate(async (name) => {
    const combatant = game.combat.combatants.find((c: any) => c.actor.name === name);
    await combatant.markActivated();
    await game.combat.setCurrentTurnFromCombatant(combatant);
  }, DEMO.character);
  await gm.setViewportSize({ width: 2560, height: 1080 });
  await openTokenHud(gm);
  await settled(gm);
  const more = gm.locator('.extended-combat-hud .action-hud .cosmere-more');
  await expect(more).toHaveCount(0);
  const wide = await paidButtons(gm);
  expect(wide.lit.length).toBeGreaterThan(5);

  // Barre rétrécie : des actions passent derrière +N. Une dépense fait alors relire ses boutons à Argon.
  await gm.setViewportSize({ width: 1100, height: 1080 });
  await expect(more.first()).toBeVisible();
  await settled(gm);
  await gm.evaluate(() => void ui.ARGON.itemButtons);
  await setRemaining(gm, 2);

  await gm.setViewportSize({ width: 2560, height: 1080 });
  await expect(more).toHaveCount(0);
  await settled(gm);
  await setRemaining(gm, 0);
  await expect.poll(async () => (await paidButtons(gm)).lit).toEqual([]);

  // Au tour suivant, tous se rallument.
  await setRemaining(gm, 3);
  await expect.poll(() => paidButtons(gm)).toEqual(wide);
});
