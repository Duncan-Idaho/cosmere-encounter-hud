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
npm run test:e2e   # dans Foundry, voir plus bas
npm run test:release   # installe une release publiée (MANIFEST_URL) ; procédure dans le README
```

- Vite, une entrée (`src/main.ts`), sans minification : Argon déduit gabarits et hooks des noms de classes. Une classe
  d'Argon se dérive directement (le gabarit vient du nom de la parente).
- Types d'Argon et du système écrits à la main dans `src/types/`, à compléter à mesure des besoins.
- Tests Vitest dans `tests/**/*.test.ts` (`tests/e2e/` exclu) ; `tests/build.test.ts` construit le module et le charge avec une doublure.
- Textes de l'interface dans `lang/en.json` et `lang/fr.json`, mêmes clés.
- Ne jamais lire le dépôt `boxfriend/enhancedcombathud-cosmere` (sans licence) : le README y renvoie, rien de plus.

### Bancs dans Foundry (`npm run test:e2e`)

Construit le module, lance une instance neuve de l'atelier, crée le monde de démonstration, joue les essais en MJ et en
joueur, arrête le serveur par son pid ; code de sortie non nul au moindre échec. Poste Windows seulement (pas en CI).

- Une fois : `npm ci`, puis `npx playwright install chromium`.
- Prérequis du poste : le clone de l'atelier (`FOUNDRY_ATELIER` pour un autre chemin) et sa copie de Foundry 13. La
  licence signée de l'atelier suffit ; à la première activation seulement, écrire `FOUNDRY_LICENSE_KEY` dans un fichier
  env ignoré (`secrets write`, sans jamais le lire) et donner son chemin dans `FOUNDRY_SECRETS_FILE`.
- Instance `hud-e2e-<empreinte du dossier>` (`E2E_INSTANCE` pour un autre nom), dans `%LOCALAPPDATA%oundry-atelier` :
  effacée au lancement suivant, laissée arrêtée à la fin (journal `serveur.log`). Jamais le profil Foundry de l'humain
  ni `link-foundry.ps1`.
- Déboguer : `E2E_KEEP=1` laisse le serveur en marche et affiche l'adresse (l'arrêter ensuite par
  `instance.ps1 arreter -Nom <nom>`) ; trace d'un échec : `npx playwright show-trace test-results\…	race.zip`.
- Un seul fichier : `npm run build`, puis `npx playwright test module.spec`.

Dans `tests/e2e/` :

| Fichier | Rôle |
| --- | --- |
| `global-setup.ts`, `instance.ts` | instance, Quench (téléchargé dans `.cache/`, somme vérifiée), arrêt |
| `demo.ts`, `seed.ts` | monde de démonstration : personnage (deux armes, pack d'actions de base), adversaire, boss, joueur propriétaire du personnage, scène, combat Advanced Encounters démarré |
| `fixtures.ts`, `foundry.ts` | pages `gm` et `player` (sessions séparées, sans canvas) ; `gmSession.errors` : erreurs de console |
| `*.spec.ts` | essais Playwright |
| `quench-module/` | tests d'intégration Mocha / Chai, dans un module de test lié à l'instance seulement, jamais publié |

- Ajouter un test Quench : un lot `cosmere-encounter-hud-tests.<nom>` dans `quench-module/tests.js` ; il tourne en MJ
  **et** en joueur et remet le monde comme il l'a trouvé. Rapports : `test-results/…/quench-<qui>.json`.
- Les essais partagent le monde et passent un par un : un essai qui le modifie le restaure.
- Le monde de démonstration donne au rôle joueur le droit de parcourir les fichiers : Quench l'exige.
- Sans canvas : `ui.ARGON.bind(acteur)` ouvre le HUD ; rien de ce qui dépend du canvas (déplacement, cibles) n'est
  couvert.

### Essai à la main dans Foundry

Après `npm run build`, extraire les scripts de l'atelier (voir son `CLAUDE.md`), puis
`instance.ps1 lancer -Nom <nom> -Module <worktree>\dist`, et `arreter` ou `supprimer` à la fin. Dans le monde `essai`,
cocher Argon, Advanced Encounters et ce module.
