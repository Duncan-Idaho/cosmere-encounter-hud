// Le monde de démonstration, sans le module d'essai du banc ni Quench.
import { reserveBench } from '../bench';
import { seedWorld } from '../seed';

export default () => reserveBench(seedWorld, [], { testModule: false });
