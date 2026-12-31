/**
 * La portée d'une infusion, comme le socle la juge (`infusions/terms.ts`, `foundry/infusions/range.ts`). L'API ne
 * l'expose pas, et `reinfuse` comme `recover` ne la vérifient pas : à retirer quand elle le fera.
 */

/** Ce qu'un talent dit de la portée de son possesseur (`ActionRule.infusionReach`). */
export type InfusionReach = ({ feet: number } | { bond: number }) & { surges?: string[] };

const ILLUMINATION = 'ill';
/** Sans talent, en pieds. */
const TOUCH = 5;
const BOND = 30;

/** `bonded` faux : la reprise d'une illusion, quand le MJ la mesure à l'allonge. */
export function infusionReach(surge: string, talents: InfusionReach[], bonded: boolean): number {
  const known = talents.filter(({ surges }) => !surges || surges.includes(surge));
  const feet = known.map((reach) => ('feet' in reach ? reach.feet : 0));
  if (!bonded || surge !== ILLUMINATION) return Math.max(TOUCH, ...feet);
  return Math.max(BOND, ...feet, ...known.map((reach) => ('bond' in reach ? reach.bond : 0)));
}
