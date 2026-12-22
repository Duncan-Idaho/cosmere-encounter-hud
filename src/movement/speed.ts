/**
 * La vitesse dont l'action Move fera un budget, avec le fork d'Advanced Encounters : sans effet de bord. Recopie de
 * `movement/conditions.ts` et `movement/engine.ts` du fork (1.3.1.16), qui ne les expose pas : d'abord les pieds
 * retirés après s'être relevé, puis la moitié (arrondie au-dessus) sous Slowed ou Prone, une seule fois ; rien sous
 * Restrained, Immobilized ou Unconscious.
 */
export function effectiveSpeed(
  rate: number,
  statuses: ReadonlySet<string> | undefined,
  penalty: number,
): number {
  const has = (...ids: string[]) => ids.some((id) => statuses?.has(id));
  if (has('restrained', 'immobilized', 'unconscious')) return 0;
  const speed = Math.max(0, rate - penalty);
  return has('slowed', 'prone') ? Math.ceil(speed / 2) : speed;
}
