# Encounter HUD – Cosmere RPG

Module Foundry VTT `cosmere-encounter-hud` : HUD de combat du système Cosmere RPG, construit sur Argon
(`enhancedcombathud`). Le suivi du travail est dans les issues GitHub (jalon : #1).

@.claude/contract.md

## Atelier Foundry

Avant de travailler, lire le `CLAUDE.md` de l'atelier commun, puis ce qu'il indique (manifeste `references.json`,
notes `notes/*.md`). Le clone de l'atelier n'a aucun fichier extrait : on le lit dans `origin/main`, par Git, sans
rien y écrire (ni `checkout`, ni `pull`, ni `worktree`).

```
git -C C:\Users\edoua\gw\projects\foundry-atelier\repo fetch origin
git -C C:\Users\edoua\gw\projects\foundry-atelier\repo show origin/main:CLAUDE.md
```

Les autres fichiers se lisent de même (`show origin/main:references.json`, `show origin/main:notes/argon.md`).
Si `fetch` échoue, lire quand même `origin/main` et le signaler : il peut être en retard.

Une connaissance nouvelle sur Foundry, Argon ou le système Cosmere : la signaler par une issue dans
`Duncan-Idaho/foundry-atelier`.

## Développement

```
npm ci
npm run build      # le module, dans dist/
npm run typecheck
npm run lint       # npm run format pour corriger
npm test
```

- Vite, une entrée (`src/main.ts`), sans minification : Argon déduit gabarits et hooks des noms de classes. Une classe
  d'Argon se dérive directement (le gabarit vient du nom de la parente).
- Types d'Argon et du système écrits à la main dans `src/types/`, à compléter à mesure des besoins.
- Tests Vitest dans `tests/*.test.ts` ; `tests/build.test.ts` construit le module et le charge avec une doublure.
- Textes de l'interface dans `lang/en.json` et `lang/fr.json`, mêmes clés.
- Ne jamais lire le dépôt `boxfriend/enhancedcombathud-cosmere` (sans licence) : le README y renvoie, rien de plus.

### Essai dans Foundry

Après `npm run build`, extraire les scripts de l'atelier (voir son `CLAUDE.md`), puis
`instance.ps1 lancer -Nom <nom> -Module <worktree>\dist`, et `arreter` ou `supprimer` à la fin. Dans le monde `essai`,
cocher Argon, Advanced Encounters et ce module.
