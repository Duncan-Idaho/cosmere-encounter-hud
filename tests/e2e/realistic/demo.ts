/** `stormlight` (défaut) ou `mistborn`. */
export const UNIVERSE = process.env.DEMO_UNIVERSE ?? 'stormlight';

/** Le monde réaliste : noms donnés par le script. Ceux des adversaires viennent des compendiums. */
export const REALISTIC = {
  player: 'Joueur démo',
  hero: 'Héros démo',
  radiant: 'Radieux démo',
  /** Le personnage aux pouvoirs métalliques du monde Mistborn, à la place du Radieux. */
  allomancer: 'Allomancien démo',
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

const STORMLIGHT_ADVERSARIES = [
  { key: 'war', pattern: 'warform' },
  { key: 'agile', pattern: 'nimbleform' },
  { key: 'boss', role: 'boss' },
];

const MISTBORN_ADVERSARIES = [
  { key: 'hazekiller', pattern: '^hazekiller$' },
  { key: 'koloss', pattern: '^koloss veteran$' },
  { key: 'boss', pattern: '^mistborn assassin$' },
];

/** Adversaires, importés tels quels du bestiaire du World Guide : leur nom, ou leur rôle. */
export const ADVERSARIES: { key: string; pattern?: string; role?: string }[] =
  UNIVERSE === 'mistborn' ? MISTBORN_ADVERSARIES : STORMLIGHT_ADVERSARIES;
