// Remise à zéro entre deux essais, appelée par le kit dans chaque session ouverte : l'état de la page (HUD,
// jetons pris, réglages du navigateur) partout, le combat et les jetons chez le MJ seulement. Les documents
// créés par les essais portent la marque du kit, qui les supprime.

const ID = 'cosmere-encounter-hud-tests';
const HUD = 'cosmere-encounter-hud';
const ARGON = 'enhancedcombathud';

const horloge = Date.now.bind(Date);
let avance = 0;
let barre;
let vue;

/** Avance l'horloge de la page : un délai mesuré par `Date.now()` passe sans l'attendre. */
function avancerHorloge(ms) {
  avance += ms;
  Date.now = () => horloge() + avance;
}

/** À la fin de la préparation du monde (MJ) : ce que chaque remise à zéro rétablit. */
async function retenirDepart() {
  const scene = game.scenes.active;
  // Pas `game.combat` : sans canevas (mise en place), la V14 n'a pas de scène vue, donc pas de combat actif.
  const combat = game.combats.find((c) => c.scene?.id === scene.id);
  await game.settings.set(ID, 'depart', {
    scene: scene.id,
    combat: combat.id,
    pause: game.paused,
    combattants: combat.combatants.map((c) => c.id),
    vision: scene.tokenVision,
    jetons: scene.tokens.map((jeton) => ({
      _id: jeton.id,
      x: jeton.x,
      y: jeton.y,
      sight: jeton.sight.toObject?.() ?? { ...jeton.sight },
    })),
  });
}

async function remettrePage() {
  Date.now = horloge;
  avance = 0;
  for (const cible of [...game.user.targets]) cible.setTarget(false);
  if (canvas.ready) {
    canvas.tokens.releaseAll();
    canvas.tokens.history.length = 0;
    // Le sélecteur de cibles d'Argon change d'outil.
    if (ui.controls.tool?.name !== 'select') {
      await ui.controls.activate({ control: 'tokens', tool: 'select' });
    }
    // Zoom et position de la vue, tels qu'à l'ouverture de la page.
    canvas.pan(vue);
    // Argon ferme son HUD 100 ms après la perte du dernier jeton : passer après sa minuterie (même délai, posée
    // avant la nôtre), sinon elle fermerait le HUD de l'essai suivant.
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await ui.ARGON?.bind(null);
  // Les tiroirs ouverts, qu'Argon retient d'un affichage à l'autre.
  if (ui.ARGON) {
    ui.ARGON._hudState.clear();
    ui.ARGON._lastExpandedDrawer = null;
  }
  game.tooltip.deactivate();
  game.tooltip.dismissLockedTooltips();
  for (const [cle, valeur] of [
    ['autoScale', true],
    ['scale', 0.5],
  ]) {
    if (game.settings.get(ARGON, cle) !== valeur) await game.settings.set(ARGON, cle, valeur);
  }
  if (ui.sidebar.expanded !== barre.deployee) ui.sidebar.toggleExpanded(barre.deployee);
  if (ui.sidebar.tabGroups.primary !== barre.onglet) {
    ui.sidebar.changeTab(barre.onglet, 'primary');
  }
}

async function remettreMonde() {
  const depart = game.settings.get(ID, 'depart');
  const combat = game.combats.get(depart.combat);
  // Monde pas encore préparé.
  if (!combat) return;
  if (game.paused !== depart.pause) game.togglePause(depart.pause, { broadcast: true });

  const enTrop = combat.combatants.filter((c) => !depart.combattants.includes(c.id));
  if (enTrop.length) {
    await combat.deleteEmbeddedDocuments(
      'Combatant',
      enTrop.map((c) => c.id),
    );
  }
  if (combat.round !== 1 || combat.turn !== null) await combat.update({ round: 1, turn: null });
  // Relu par identifiant : Advanced Encounters peut recréer des combattants pendant la boucle.
  for (const id of [...combat.combatants.keys()]) {
    const combattant = combat.combatants.get(id);
    if (!combattant?.parent) continue;
    await combattant.resetActivation();
    if (!combattant.isBoss && combattant.turnSpeed === 'fast') await combattant.toggleTurnSpeed();
    await combattant.onTurnStart();
    await combattant.unsetFlag(HUD, 'travel');
  }

  const scene = game.scenes.get(depart.scene);
  if (scene.tokenVision !== depart.vision) await scene.update({ tokenVision: depart.vision });
  await scene.updateEmbeddedDocuments(
    'Token',
    depart.jetons.map((jeton) => ({ ...jeton, movementAction: null })),
    { animate: false },
  );
  for (const jeton of scene.tokens) {
    if (jeton.movementHistory.length) await jeton.clearMovementHistory();
  }
  const messages = game.messages.map((m) => m.id);
  if (messages.length) await ChatMessage.deleteDocuments(messages);
}

async function remiseAZero() {
  await remettrePage();
  if (game.user.isGM) await remettreMonde();
  // Rien de cette remise ne doit arriver pendant l'essai suivant.
  await globalThis[Symbol.for('banc.repos')].attendre(2_000);
}

Hooks.once('init', () => {
  game.settings.register(ID, 'depart', {
    scope: 'world',
    config: false,
    type: Object,
    default: {},
  });
  game.modules.get(ID).api = { avancerHorloge, retenirDepart, remiseAZero };
});

Hooks.once('canvasReady', () => {
  const { pivot, scale } = canvas.stage;
  vue = { x: pivot.x, y: pivot.y, scale: scale.x };
});

Hooks.once('ready', () => {
  barre = { deployee: ui.sidebar.expanded, onglet: ui.sidebar.tabGroups.primary };
});
