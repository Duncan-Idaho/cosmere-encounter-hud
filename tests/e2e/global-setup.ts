// Banc principal, par le service de bancs : monde de démonstration (seed.ts).
import { reserveBench } from './bench';
import { seedWorld } from './seed';

export default () => reserveBench(seedWorld);
