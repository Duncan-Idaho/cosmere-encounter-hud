// Bancs réalistes, par le service de bancs : l'instance a déjà les modules de règles des deux univers, il reste à
// activer ceux de l'univers joué (DEMO_UNIVERSE, demo.ts).
import { reserveBench } from '../bench';
import { universeModules } from '../content';
import { UNIVERSE } from './demo';
import { seedStormlight } from './seed';
import { seedMistborn } from './seed-mistborn';

export default () =>
  reserveBench(UNIVERSE === 'mistborn' ? seedMistborn : seedStormlight, universeModules(UNIVERSE));
