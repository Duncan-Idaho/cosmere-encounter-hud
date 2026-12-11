/** `stormlight` (défaut) ou `mistborn`, qui n'a pas encore son script de peuplement. */
export const UNIVERSE = process.env.DEMO_UNIVERSE ?? 'stormlight';

/** Le monde réaliste : noms donnés par le script. Ceux des adversaires viennent des compendiums. */
export const REALISTIC = {
  player: 'Joueur démo',
  hero: 'Héros démo',
  radiant: 'Radieux démo',
  scene: 'Scène démo',
};

/**
 * Empreintes d'actions, comme le fork d'Advanced Encounters les calcule :
 * `sha256("cosmere-advanced-encounters/movement:" + action.system.id)`. Les noms ne sont pas écrits
 * ici (contenu sous licence).
 */
export const MOVEMENT_KEYS = {
  /** Action d'un pouvoir de la liste intégrée du fork : vitesse entière, action gratuite. */
  listedPower: 'cce8367f5ea7376b9df9c07e56e8ad6dbcdfa0e6653fc9822812356018cf9616',
  /** Action d'un pouvoir hors liste, que l'amont 1.3.1 prenait pour un déplacement. */
  falsePower: '13b324eb76e870e020db71ac1d6ea5c9b510db355c4e8652bac83745a2859365',
};

/** Adversaires, importés tels quels du bestiaire du World Guide : la forme chanteuse, ou le rôle. */
export const ADVERSARIES = [
  { key: 'war', pattern: 'warform' },
  { key: 'agile', pattern: 'nimbleform' },
  { key: 'boss', role: 'boss' },
] as const;
