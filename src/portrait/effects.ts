// Les effets montrés sur le portrait. Argon prend `actor.temporaryEffects`, d'où Foundry 14 a retiré les états
// sans durée (Prone, Focused…) : on garde la règle de Foundry 13, un effet temporaire ou qui porte un état.

export interface PortraitEffect {
  active: boolean;
  isTemporary: boolean;
  statuses: { size: number };
  img: string;
  name: string;
  uuid: string;
  description: string;
}

export interface EffectsActor {
  allApplicableEffects(): Iterable<PortraitEffect>;
}

export const shownEffects = (actor: EffectsActor): PortraitEffect[] =>
  [...actor.allApplicableEffects()].filter(
    (effect) => effect.active && (effect.isTemporary || effect.statuses.size > 0),
  );
