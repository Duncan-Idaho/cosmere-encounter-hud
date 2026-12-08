// Modules de règles (contenu sous licence) : ceux de chaque univers, installés depuis la source à la
// mise en place de l'instance (premium.ts). Sans Foundry ni Playwright : tests/content.test.ts.

const UNIVERSES = ['stormlight', 'mistborn'];

export function universeModules(universe: string): string[] {
  if (!UNIVERSES.includes(universe)) {
    throw new Error(`univers inconnu : ${universe} (${UNIVERSES.join(', ')})`);
  }
  return [`cosmere-rpg-${universe}-handbook`, `cosmere-rpg-${universe}-worldguide`];
}

/** L'adresse d'un contenu protégé donne accès à son téléchargement : jamais dans un journal. */
export function withoutUrls(message: string): string {
  return message.replace(/https?:\/\/[^\s"')\]]+/g, '<adresse>');
}

/** `hud-recette` est l'instance de recette de l'humain : aucun banc ne l'efface. */
export function assertInstanceName(name: string): void {
  if (name.toLowerCase() === 'hud-recette') {
    throw new Error("hud-recette est réservée à la recette de l'humain : prendre un autre nom");
  }
}
