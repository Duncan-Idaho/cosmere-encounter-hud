// Banc Foundry 14, par le service de bancs, qui y met le système Cosmere porté. Argon est celui de l'instance (5), ou
// Argon 6 avec `E2E_ARGON=6`.
import { reserveBench } from './bench';
import { fetchPackage } from './packages';
import { seedWorld } from './seed';

export default async () =>
  reserveBench(seedWorld, [], {
    generation: '14',
    extraLinks: process.env.E2E_ARGON === '6' ? [await fetchPackage('argon6')] : [],
  });
