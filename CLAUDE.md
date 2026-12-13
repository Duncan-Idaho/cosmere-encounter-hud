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
npm run test:e2e:v14   # le même banc en Foundry 14 (E2E_ARGON=6 pour Argon 6), voir plus bas
npm run test:e2e:stormlight   # monde réaliste (:mistborn pour Mistborn), voir plus bas
npm run demo       # monde réaliste laissé en marche, voir plus bas
npm run test:release   # installe une release publiée (MANIFEST_URL) ; procédure dans le README
```

- Vite, une entrée (`src/main.ts`), sans minification : Argon déduit gabarits et hooks des noms de classes. Une classe
  d'Argon se dérive directement (le gabarit vient du nom de la parente).
- Types d'Argon et du système écrits à la main dans `src/types/`, à compléter à mesure des besoins.
- Tests Vitest dans `tests/**/*.test.ts` (`tests/e2e/` exclu) ; `tests/build.test.ts` construit le module et le charge avec une doublure.
- Textes de l'interface dans `lang/en.json` et `lang/fr.json`, mêmes clés.
- Ne jamais lire le dépôt `boxfriend/enhancedcombathud-cosmere` (sans licence) : le README y renvoie, rien de plus.

### Dimensionnement du HUD (à lire avant tout style)

Retour d'expérience de l'humain : c'est ce qui a le plus mis en échec les sessions sur la version précédente, avec des
éléments beaucoup trop petits ou beaucoup trop gros.

Argon 4.1.2 met **tout le HUD à l'échelle** par `transform: scale(e)` (`scripts/app/CoreHud.js`, `setPosition`) :

- réglage client `autoScale`, actif par défaut : `e = window.innerHeight / 2000`, plafonné à 1 (758 px de haut : 0,38 ;
  900 : 0,45 ; 1080 : 0,54 ; 1440 : 0,72) ;
- sinon, réglage client `scale`, de 0,1 à 1, 0,5 par défaut ;
- les infobulles ont leur propre réglage, `tooltipScale` (0,7 par défaut).

Une taille écrite en CSS n'est donc **pas** la taille à l'écran : à 1080 px de haut, un texte de 20 px s'affiche à
11 px environ. `offsetWidth` et `offsetHeight` donnent la taille avant échelle, `getBoundingClientRect()` la taille
affichée.

- Reprendre les proportions des éléments voisins d'Argon plutôt que des tailles habituelles d'une page web.
- Juger la taille **affichée**, à plusieurs hauteurs de fenêtre (au moins 758 et 1440 px) et avec `autoScale`
  désactivé ; une capture à la seule taille des bancs (1600 × 900) ne suffit pas.
- Aucun écouteur de redimensionnement de la fenêtre trouvé dans les scripts d'Argon : après un changement de taille,
  redessiner le HUD avant de mesurer (non vérifié en jeu).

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
- Sans canvas par défaut : `ui.ARGON.bind(acteur)` ouvre le HUD, sans zone de déplacement (Argon ne la crée qu'avec un
  jeton). `join(…, { canvas: true })` charge la scène (`movement.spec.ts`) ; le ciblage n'est pas couvert.

### Banc en Foundry 14 (`npm run test:e2e:v14`)

Instance `<nom>-v14`, Argon 5.1.0 de l'atelier, ou Argon 6 (`E2E_ARGON=6`, lié depuis `.cache/`). Le système 3.1.2 et
Advanced Encounters 1.3.1 n'ont pas de version V14 : leur zip publié (somme vérifiée, `tests/e2e/instance.ts`) est
installé avec `compatibility.maximum` retiré, dans l'instance seulement. Rapports dans `test-results/v14-argon<5|6>/`
(un `npm run test:e2e` les efface).

- Le système non porté perd en V14 ses champs de données maison : les événements des objets (un pack n'accorde
  rien ; `seed.ts` accorde ses actions lui-même) et l'action de frappe des armes (erreur « Invalid Item state »). Les
  essais qui en dépendent échouent en V14 : ce n'est pas un défaut du HUD.
- Sans canvas, la V14 ne tient pour actif qu'un combat de la scène vue : le combat de démonstration n'y a pas de scène.
- Argon 6 ouvre au MJ un dialogue de choix du style, qui prend le clavier : `seed.ts` le marque comme vu.
- Onglet des états d'Argon 5/6 : `conditions.spec.ts` ; captures des styles d'Argon 6 : `styles.spec.ts`.

### Modules de règles (Stormlight, Mistborn) : toujours depuis la source

Décision de l'humain (#24) : toute instance de test ou de recette qui a besoin d'un module de règles le **télécharge
depuis la source en ligne à sa mise en place**, à chaque fois, comme l'humain le fait. Ne pas lier la copie
`C:\Users\edoua\gw\cache\cosmere-modules\` : elle ne sert qu'à l'analyse (elle peut être incomplète ou en retard).

La procédure est `installModules` (`tests/e2e/premium.ts`), à réutiliser :

1. Instance neuve de l'atelier : sa licence, au compte de l'humain, donne droit aux contenus premium achetés. Ni la clé
   ni `license.json` ne sont lus.
2. Une session MJ attend la fin de la migration du monde neuf, puis le ferme (`game.shutDown()`) : sans mot de passe
   d'administration, la page de connexion refuse de le faire.
3. Sur `/setup` : `game.getPackages({ type: 'module' })`, vérifier `owned` pour un paquet `protected`, puis
   `game.installPackage({ type: 'module', id, manifest })` avec le `manifest` de la liste (dernière version).
4. Rouvrir le monde (`game.post({ action: 'launchWorld', world })`), puis cocher les modules.

Les adresses de téléchargement donnent accès au contenu : ne pas les écrire dans un journal. Identifiants :
`cosmere-rpg-<stormlight|mistborn>-<handbook|worldguide>`. Il faut le réseau ; compter environ une minute pour les deux
modules Stormlight. Le contenu reste dans les données de l'instance (`%LOCALAPPDATA%\foundry-atelier`).

### Monde réaliste (`npm run demo`, `npm run test:e2e:stormlight`)

Ce dépôt est public : rien des modules de règles n'y entre, ni fichier, ni texte, ni image, ni capture (celles des essais
vont dans `test-results/`, ignoré). `npm run test:e2e` n'en dépend pas et ne les télécharge pas.

- Le monde : « Héros démo » (ascendance, culture, voie du guerrier et ses talents, armes, packs d'actions), « Radieux
  démo » (Marchevent : voie radieuse, surges, talents, actions de Fulgiflamme, marche et vol), un chanteur en forme de
  guerre, un en forme agile et un boss importés tels quels du bestiaire, combat Advanced Encounters démarré, « Joueur
  démo » propriétaire des deux personnages. Les objets des personnages viennent du Handbook ; chacun tient deux armes
  (un jeu tenable), les autres restent dans l'inventaire ; la vitesse de vol est fixée par le script.
- `npm run test:e2e:stormlight` : essais de `tests/e2e/realistic/`, puis arrêt.
- `npm run test:e2e:mistborn` : de même sur le monde Mistborn (essais `mistborn-*.spec.ts` et `unarmed.spec.ts` ;
  ceux propres à Stormlight sont ignorés). Gestes communs aux deux peuplements : `realistic/seed-tools.ts`.
- Étude de mise en page (#26) : `realistic/layout.spec.ts` mesure, par écran, échelle et barre latérale, la place de la
  barre avant la saisie de conversation ou la barre latérale, et ce qui y tient en petits boutons (calculs dans
  `tests/e2e/layout/capacity.ts`). Rapport chiffré `test-results/…/mesures.md` ; maquettes dans `docs/maquettes.html`.
- `npm run demo` : crée l'instance `hud-demo` (`E2E_INSTANCE` pour un autre nom), vérifie le monde et la **laisse en
  marche** ; l'adresse est affichée, utilisateurs `Gamemaster` et `Joueur démo` sans mot de passe (navigateur de ce
  poste ; `Espace` lève la pause). La relancer l'efface et la recrée. Le module lié est le `dist/` du dossier d'où la
  commande part : le garder. `hud-recette` est refusée.
- `npm run demo:vierge` : le même monde, sans notre module (ni lié ni activé) : à la recette, l'humain l'installe lui-même 
  par l'URL du manifeste, première étape. Mêmes utilisateurs ; `E2E_INSTANCE` pour un autre nom. Les raccourcis clavier de Foundry 
  (Ctrl+Z) sont un réglage du navigateur de chaque personne : le monde ne peut pas les poser.
- Arrêter `hud-demo` : extraire les scripts de l'atelier (voir son `CLAUDE.md`), puis
  `instance.ps1 arreter -Nom hud-demo` (`supprimer` pour l'effacer).
- Fork d'Advanced Encounters (#91) : `$env:DEMO_ENCOUNTERS_MANIFEST = '<manifeste>'` l'installe par son manifeste à la
  place de l'amont, pour `npm run demo` comme pour `npm run test:e2e:stormlight` (l'essai propre au fork, dans
  `realistic/hud.spec.ts`, est ignoré sans lui). Ne pas passer par `instance.ps1 -Fork` tant que `references.json` de
  l'atelier a une version de retard. Le HUD reconnaît le fork à son API (`api.registerMovement`), jamais à sa version.
- Recette d'une pré-release du HUD : `$env:DEMO_HUD_MANIFEST = '<manifeste>'` l'installe par son manifeste au lieu de
  lier `dist/` ; `$env:DEMO_LINK_MODULES = '<dossier>;<dossier>'` lie et active des modules en plus (le module d'essai
  de l'API du fork, `tests/e2e/test-module`).
- Mistborn : `$env:DEMO_UNIVERSE = 'mistborn'` (puis `npm run demo`) installe son Handbook et son World Guide et crée
  « Héros démo » et « Allomancien démo » (Fils-des-brumes : fer, acier, potin, avec leurs talents et une fiole de
  chacun), à « Joueur démo », un tueur de brumeux, un koloss vétéran et un boss assassin Fils-des-brumes importés tels
  quels, combat démarré.
- La liste des paquets de Foundry revient parfois vide (le serveur interroge foundryvtt.com et le client abandonne
  après 30 s) : la mise en place réessaie, ce qui peut durer plusieurs minutes.

### Essai à la main dans Foundry

Après `npm run build`, extraire les scripts de l'atelier (voir son `CLAUDE.md`), puis
`instance.ps1 lancer -Nom <nom> -Module <worktree>\dist`, et `arreter` ou `supprimer` à la fin. Dans le monde `essai`,
cocher Argon, Advanced Encounters et ce module.
