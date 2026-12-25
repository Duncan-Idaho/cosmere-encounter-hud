/** Ce que contient le monde de démonstration ; partagé entre le script de création et les essais. */
export const DEMO = {
  gm: 'Gamemaster',
  player: 'Joueur démo',
  character: 'Personnage démo',
  adversary: 'Adversaire démo',
  boss: 'Boss démo',
  scene: 'Scène démo',
};

/** Module sous test, tel que déclaré dans son module.json. */
export const MODULE_ID = 'cosmere-encounter-hud';
export const TEST_MODULE_ID = 'cosmere-encounter-hud-tests';

/** Modules activés dans le monde de démonstration. */
export const MODULES = [
  'enhancedcombathud',
  'cosmere-enhanced-system',
  'cosmere-advanced-encounters',
  'quench',
  MODULE_ID,
  TEST_MODULE_ID,
];
