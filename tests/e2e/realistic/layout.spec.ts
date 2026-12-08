// Étude de mise en page (#26) : par taille d'écran, échelle d'Argon et état de la barre latérale,
// la place que la barre d'actions peut prendre avant de recouvrir la conversation ou la barre
// latérale, et ce qu'il y tient en petits boutons (deux par colonne). Mesuré dans Foundry, sur les
// acteurs réalistes. Rapport chiffré : test-results/…/mesures.json et mesures.md ; captures à côté
// (ignorées : elles montrent du contenu sous licence).
import { writeFileSync } from 'node:fs';
import { expect, test } from '../fixtures';
import { DEMO } from '../demo';
import { join, leave } from '../foundry';
import { summarize, type Measure, type Rect } from '../layout/capacity';
import { REALISTIC, UNIVERSE } from './demo';
import { findAdversaries } from './lookup';

test.skip(UNIVERSE !== 'stormlight', 'essais du monde Stormlight');

const SCREENS = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];
/** `auto` : réglage par défaut d'Argon (hauteur / 2000) ; sinon l'échelle manuelle. */
const SCALES = ['auto', 0.5, 0.75] as const;
const SIDEBAR = ['repliée', 'dépliée'] as const;

/** Joué dans la page : autonome, sans import. */
async function measureInPage(actorName: string): Promise<Measure> {
  {
    const g = globalThis as any;
    const token = g.canvas.tokens.placeables.find((t: any) => t.name === actorName);
    if (token) token.control({ releaseOthers: true });
    await g.ui.ARGON.bind(token ?? g.game.actors.getName(actorName));
    // Argon n'écoute pas le redimensionnement : replacer le HUD une fois rendu.
    for (let i = 0; i < 50 && !document.querySelector('.extended-combat-hud .action-hud'); i++)
      await new Promise((r) => setTimeout(r, 100));
    if (g.ui.ARGON.element) g.ui.ARGON.setPosition();
    await new Promise((r) => setTimeout(r, 800));

    const rect = (el: Element | null): Rect | null => {
      if (!el) return null;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity === 0)
        return null;
      const b = el.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    const hud = document.querySelector('.extended-combat-hud') as HTMLElement;
    const bar = hud.querySelector('.action-hud') as HTMLElement;
    const scale = new DOMMatrix(getComputedStyle(hud).transform).a;
    const panels = [...bar.querySelectorAll(':scope > .actions-container')] as HTMLElement[];
    const width = (selector: string) =>
      (bar.querySelector(`:scope > .actions-container${selector}`) as HTMLElement | null)
        ?.offsetWidth ?? 0;

    // Sonde : un panneau de colonnes à deux boutons, avec les classes et donc le style d'Argon.
    const probe = (columns: number) => {
      const panel = document.createElement('div');
      panel.className = 'actions-container';
      panel.dataset.title = 'probe';
      for (let i = 0; i < columns; i++) {
        const column = document.createElement('div');
        column.className = 'action-element-container';
        column.innerHTML = '<div class="action-element"></div><div class="action-element"></div>';
        panel.append(column);
      }
      bar.append(panel);
      const w = panel.offsetWidth;
      panel.remove();
      return w;
    };
    const one = probe(1);
    const four = probe(4);
    const column = (four - one) / 3;

    const full = document.createElement('div');
    full.className = 'actions-container';
    full.innerHTML = '<div class="action-element"></div>';
    bar.append(full);
    const fullButton = (full.firstElementChild as HTMLElement).offsetWidth;
    full.remove();

    // Coûts, comme src/actions/cost.ts (sans les frappes, l'attaque à mains nues, ni les actions
    // d'un objet à équiper qui ne l'est pas).
    const actor = g.game.actors.getName(actorName);
    const counts: Record<string, number> = {};
    for (const action of actor.actions) {
      if (action.isStrikeAction || ['unarmed-attack', 'unarmed'].includes(action.system.id))
        continue;
      if (action.parent?.hasUsableActions === false) continue;
      const { type, value } = action.system.activation?.cost ?? {};
      const cost =
        type === 'act'
          ? value === 2
            ? 'act2'
            : value === 3
              ? 'act3'
              : 'act1'
          : ({ fre: 'free', rea: 'reaction', spe: 'special' } as Record<string, string>)[type];
      if (cost) counts[cost] = (counts[cost] ?? 0) + 1;
    }

    const barRect = bar.getBoundingClientRect();
    const portrait = hud.querySelector('.portrait-hud')!.getBoundingClientRect();
    return {
      scale,
      band: { top: Math.min(portrait.top, barRect.top), bottom: barRect.bottom },
      start: barRect.left,
      end: Math.max(...panels.map((p) => p.getBoundingClientRect().right)),
      obstacles: {
        conversation: rect(document.querySelector('#chat-notifications #chat-message')),
        sidebar: rect(document.querySelector('#sidebar')),
        hotbar: rect(document.querySelector('#hotbar:not(.ech-hidden)')),
        players: rect(document.querySelector('#players:not(.ech-hidden)')),
      },
      transient: { notifications: rect(document.querySelector('#chat-notifications')) },
      unit: { column, panel: one - column, fullButton },
      fixed: {
        turn: width('.cosmere-turn-panel'),
        strikes: width('[data-title="Strikes"]'),
        macro: width('[data-title="Macro"]'),
      },
      counts,
    };
  }
}

test('la place de la barre, par écran, échelle et barre latérale', async ({
  browser,
  baseURL,
}, info) => {
  test.setTimeout(900_000);
  const session = await join(browser, baseURL!, DEMO.gm, { canvas: true });
  const { page } = session;
  await page.waitForFunction(() => !!(globalThis as any).canvas?.ready);
  const adversaries = Object.values(await findAdversaries(page)).map((a) => a.name);
  const actors = [REALISTIC.hero, REALISTIC.radiant, ...adversaries];

  const rows: Record<string, unknown>[] = [];
  try {
    for (const screen of SCREENS) {
      await page.setViewportSize(screen);
      for (const scale of SCALES) {
        await page.evaluate(async (s) => {
          await game.settings.set('enhancedcombathud', 'autoScale', s === 'auto');
          if (s !== 'auto') await game.settings.set('enhancedcombathud', 'scale', s);
        }, scale);
        for (const sidebar of SIDEBAR) {
          await page.evaluate((open) => ui.sidebar.toggleExpanded(open), sidebar === 'dépliée');
          await page.waitForTimeout(600);
          for (const actor of actors) {
            const m = await page.evaluate(measureInPage, actor);
            const r = summarize(m, screen.width);
            rows.push({
              screen: `${screen.width}×${screen.height}`,
              scale,
              sidebar,
              actor: actors.indexOf(actor),
              displayedScale: +m.scale.toFixed(3),
              start: Math.round(m.start),
              currentEnd: Math.round(m.end),
              ...r,
              unit: m.unit,
              fixed: m.fixed,
              counts: m.counts,
            });
            if (actor === REALISTIC.radiant) {
              await page.screenshot({
                path: info.outputPath(`${screen.width}x${screen.height}-${scale}-${sidebar}.png`),
              });
            }
          }
        }
      }
    }
  } finally {
    await page.evaluate(async () => {
      await game.settings.set('enhancedcombathud', 'autoScale', true);
      await game.settings.set('enhancedcombathud', 'scale', 0.5);
      ui.sidebar.toggleExpanded(true);
    });
    await leave(session);
  }

  writeFileSync(
    info.outputPath('mesures.json'),
    JSON.stringify({ actors: actors.length, rows }, null, 2),
  );
  writeFileSync(info.outputPath('mesures.md'), table(rows));
  console.log(table(rows));
  expect(rows.length).toBe(SCREENS.length * SCALES.length * SIDEBAR.length * actors.length);
});

/** Un tableau Markdown, sans nom d'acteur ni d'action (contenu sous licence) : des nombres. */
function table(rows: Record<string, any>[]): string {
  const cols: [string, (r: any) => unknown][] = [
    ['Écran', (r) => r.screen],
    ['Échelle', (r) => r.scale],
    ['Barre latérale', (r) => r.sidebar],
    ['Acteur', (r) => r.actor],
    ['Échelle affichée', (r) => r.displayedScale],
    ['Petit bouton (px)', (r) => r.smallButton],
    ['Début', (r) => r.start],
    ['Limite', (r) => `${Math.round(r.limit.limit)} (${r.limit.by})`],
    ['Avec notifications', (r) => Math.round(r.limitWithNotifications.limit)],
    ['Place', (r) => r.available],
    ['Barre actuelle', (r) => `${r.currentEnd}${r.currentOverlaps ? ' (recouvre)' : ''}`],
    ['Colonnes, barre vide', (r) => r.columnsEmptyBar],
    ['Colonnes pour les actions', (r) => r.columnsForActions],
    ['Panneaux max.', (r) => r.maxPanels],
    ['Voulu 1-2 actions', (r) => r.neededAct12],
    ['Voulu tout', (r) => r.neededAll],
  ];
  const line = (cells: unknown[]) => `| ${cells.join(' | ')} |`;
  return (
    [
      line(cols.map(([h]) => h)),
      line(cols.map(() => '---')),
      ...rows.map((r) => line(cols.map(([, f]) => f(r)))),
    ].join('\n') + '\n'
  );
}
