/** `stormlight` (défaut) ou `mistborn`, qui n'a pas encore son script de peuplement. */
export const UNIVERSE = process.env.DEMO_UNIVERSE ?? 'stormlight';

/** Le monde réaliste : noms donnés par le script. Ceux des adversaires viennent des compendiums. */
export const REALISTIC = {
  player: 'Joueur démo',
  hero: 'Héros démo',
  radiant: 'Radieux démo',
  scene: 'Scène démo',
};

/** Adversaires, importés tels quels du bestiaire du World Guide : la forme chanteuse, ou le rôle. */
export const ADVERSARIES = [
  { key: 'war', pattern: 'warform' },
  { key: 'agile', pattern: 'nimbleform' },
  { key: 'boss', role: 'boss' },
] as const;
