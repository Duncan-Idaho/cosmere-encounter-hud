# Encounter HUD – Cosmere RPG

Module Foundry VTT `cosmere-encounter-hud` : HUD de combat du système Cosmere RPG, construit sur Argon
(`enhancedcombathud`). Le suivi du travail est dans les issues GitHub (jalon : #1).

@.claude/contract.md

## Versions visées

| Dépendance | Version | Source |
| --- | --- | --- |
| Foundry VTT | 13.351 et 14.371 | code non public : pas de lien |
| Système `cosmere-rpg` | 3.2.2 en V13 ; 3.2.0 portée (`3.2.0.1`) en V14 | `the-metalworks/cosmere-rpg`, tags `release-3.2.2`, `release-3.2.0` ; la version portée est fournie par le service de bancs |
| Stormlight Handbook (contenu officiel) | 3.1.1 en V13, jamais la 3.1.0 (casse sous Windows) | contenu premium : pas de lien |
| Argon (`enhancedcombathud`) | 4.1.2 en V13 ; 5.1.0 et 6.0.9 en V14 | `theripper93/enhancedcombathud`, tags `4.1.2`, `5.1.0`, `6.0.9` |
| Argon D&D 5e (exemple d'extension) | 5.1.5 en V13 ; 6.1.0 en V14 | `theripper93/enhancedcombathud-dnd5e` |
| Advanced Encounters | fork 2.0.0, exigé (#156) ; original non pris en charge | `Duncan-Idaho/cosmere-advanced-encounters` tag `release-2.0.0` |
| Cosmere Enhanced System (« le socle ») | lu en 1.5.0 ; 1.4.0 au moins, exigé sans repli (#156, #101) | `Duncan-Idaho/cosmere-enhanced-system` tag `v1.5.0` (`docs/api.md`, `src/api/types.ts`) |

Les bancs jouent la **dernière release** du fork d'Advanced Encounters et du socle, que l'instance du service sert
(`kit/BANCS.md`, « Dépendances servies par l'instance ») ; `bench.ts` contrôle qu'elle répond au minimum qu'exige
`module.json` (pas de `verified`, que Foundry 13 signale à tort). La démonstration et l'essai de release les installent
par le manifeste de `module.json`. La table ci-dessus dit les versions dont le code a été lu.

Lire le code d'une dépendance à son tag (clone en lecture seule hors du dépôt), jamais sa branche principale. Ces
versions sont tenues à jour par des issues de ce dépôt.

## Connaissances nouvelles

Ce qui servirait au-delà de ce module (Foundry, système, Argon, modules tiers) se fait savoir aussitôt par l'outil `remonter`
du gouverneur (skill `remontee`) : un sujet par appel, compréhensible seul.

## Instance de test (`tests/e2e/lanceur/`)

Les bancs passent par le service de bancs du poste (section « Bancs »). Le lanceur de ce dépôt ne sert plus qu'à ce que le
service ne fait pas : essai à la main, `npm run demo` et `demo:vierge` (le monde reste ouvert à l'humain) et
`npm run test:release` (installation depuis l'écran de configuration). Il installe les versions de `tests/e2e/lanceur/manifeste.json`, démarre Foundry sur un port libre de `127.0.0.1` et
n'écrit jamais dans les données Foundry de la machine.

```
pwsh -File tests/e2e/lanceur/instance.ps1 lancer -Nom <nom> -Module <worktree>\dist
pwsh -File tests/e2e/lanceur/instance.ps1 arreter -Nom <nom>     # par pid ; supprimer pour effacer
```

Prérequis du poste (Windows, PowerShell 7), fournis hors de ce dépôt et réglés une fois pour l'utilisateur Windows :

- `FOUNDRY_TEST_ROOT` : racine des instances (défaut `%LOCALAPPDATA%\foundry-test`), avec la copie de Foundry
  (`foundry/v<génération>/resources/app`) et la licence signée. À la première activation seulement,
  `FOUNDRY_LICENSE_KEY` dans un fichier env ignoré par Git, donné par `-Secrets` (bancs : `FOUNDRY_SECRETS_FILE`) ; une
  session ne lit jamais ce fichier.
- `FOUNDRY_TEST_PROTECTED` : dossiers de la machine où rien ne doit être écrit, séparés par « ; ».

Les fichiers du lanceur sont une copie : on ne les modifie pas ici (une nouvelle copie arrive par une issue de ce
dépôt) ; un défaut se signale par l'outil `remonter`.

## Développement

```
npm ci
npm run build      # le module, dans dist/
npm run typecheck
npm run lint       # npm run format pour corriger
npm test
npm run test:e2e   # dans Foundry, par le service de bancs, voir plus bas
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

### Bancs (`npm run test:e2e`, `test:e2e:stormlight`, `test:e2e:mistborn`)

Ils passent par le **service de bancs** du poste, avec le kit de `tests/e2e/kit/` (guide complet : `BANCS.md`, version :
`VERSION`). Le kit est une copie : on ne le modifie pas ici, un défaut se signale par l'outil `remonter`. Le service tient la
file d'attente, lance une instance prête (système, Argon, modules de règles des deux univers) et l'efface à la fin ; le
module ne lance pas Foundry. Sans `FOUNDRY_BANCS_JETON` ou sans service : « banc en jeu non disponible », sans repli. Pas
en CI.

- Une fois : `npm ci`, puis `npx playwright install chromium`.
- Pendant le travail, un sous-ensemble : `npm run build`, puis `npx playwright test undo.spec` ou `--grep "<motif>"`
  (`--config playwright.stormlight.config.ts` pour les réalistes). Avant la PR, les trois bancs complets, **en arrière-plan** :
  le service sert dans l'ordre d'arrivée, un banc peut attendre son tour.
- Avancement : `GET /suivi/encours` et `GET /suivi/<nom>` du service. Échec : `npx playwright show-trace
  test-results/<essai>/trace.zip`.
- L'instance sert le fork d'Advanced Encounters et le socle : le banc les nomme dans `modules`, sans rien télécharger.
  Elle n'a pas Quench : `packages.ts` le télécharge **avant** la réservation (somme vérifiée, dans `.cache/`) et le banc
  le lie.
- `npm run test:e2e` rejoue aussi l'initialisation **sans le module d'essai** (`tests/e2e/init/`,
  `playwright.init.config.ts`) : le module d'essai peut masquer une panne au démarrage.

Quand un essai e2e est justifié : seulement pour un **geste réel** (clic, glisser, menu) et ce que seul un client Foundry
montre (rendu, sockets entre MJ et joueur). Calculs et règles : Vitest. Comportement dans Foundry sans geste : Quench.

Dans `tests/e2e/` :

| Fichier | Rôle |
| --- | --- |
| `kit/` | kit de banc, copie |
| `bench.ts`, `global-setup.ts`, `global-setup.v14.ts`, `packages.ts` | réservation, paquets liés, contrôle des versions, monde peuplé |
| `reset.spec.ts` | la remise à zéro rend la vision et la vue |
| `demo.ts`, `seed.ts` | monde de démonstration : personnage (deux armes, pack d'actions de base), adversaire, boss, joueur propriétaire du personnage, scène, combat Advanced Encounters démarré |
| `fixtures.ts` | sessions `mj` et `joueur` du kit (pages `gm` et `player`), une connexion par worker, avec le canevas ; après chaque essai, aucune erreur de console ne vient de notre module |
| `hud.ts` | gestes sur le HUD ; `settled(page)` attend un HUD posé, `landed(page)` un jeton arrivé |
| `titles.ts` | noms lus sur les boutons : mots coupés, texte tronqué, noms confondus (taille posée par `src/argon/name.ts`) |
| `*.spec.ts` | essais Playwright |
| `quench-module/` | module d'essai, lié à l'instance seulement, jamais publié : `repos.mjs` (copie du kit, à rediffuser avec lui), `remise.js` (remise à zéro), `tests.js` (Quench, Mocha / Chai) |
| `instance.ts`, `premium.ts`, `lanceur/`, `realistic/global-setup.demo.ts` | instance propre : `demo`, `test:release` seulement |

Règles d'écriture :

- **Remise à zéro.** Les essais partagent le monde et les pages, sans reconnexion. Après chacun, `remise.js` remet dans chaque
  page le HUD fermé, les jetons lâchés, l'horloge, l'échelle d'Argon, la barre latérale, le zoom et la position de la vue, et chez le MJ le combat, la place
  des jetons, la vision (jetons et scène), la pause et les messages ; le kit ferme les fenêtres et supprime ce qui porte la marque. Un essai marque donc
  ce qu'il crée (`marquer(données, marque)`) et ne remet lui-même que le reste : fiche d'un acteur de démonstration,
  réglage, macros de la barre, style ajouté à la page.
- **Jamais d'attente fixe** (`waitForTimeout`) : attendre un état, `settled(page)` pour le HUD, `attendreRepos(page)` pour « rien
  d'autre ne se passe ». Un délai que le code mesure par `Date.now()` passe par l'`avancerHorloge` du module d'essai. Seule
  exception, commentée : l'infobulle qui doit rester après la minuterie de Foundry (`tooltip.spec.ts`).
- **Le canevas anime les jetons** : après un déplacement, `landed(page)` avant le geste suivant, sinon un Ctrl+Z ou un autre
  déplacement part d'une position intermédiaire.
- Ajouter un test Quench : un lot `cosmere-encounter-hud-tests.<nom>` dans `quench-module/tests.js` ; il tourne en MJ
  **et** en joueur et remet le monde comme il l'a trouvé. Rapports : `test-results/…/quench-<qui>.json`. Quench exige que le
  rôle joueur puisse parcourir les fichiers : le monde de démonstration lui en donne le droit.
- `ui.ARGON.bind(acteur)` ouvre le HUD ; `openTokenHud` prend le jeton, qu'il faut à la colonne de gauche.

### Banc en Foundry 14 (`npm run test:e2e:v14`)

Le banc principal, par le service de bancs (`generation: '14'`) : Foundry 14.371, système Cosmere porté (`3.2.0.1`, base
3.2.0) et Argon 5 de l'instance, ou Argon 6 (`E2E_ARGON=6`, lié depuis `.cache/`). Rapports dans
`test-results/v14-argon<5|6>/` (un `npm run test:e2e` les efface).

- Pas de contenu premium en V14 : les bancs réalistes n'y sont pas joués.
- Sans canevas (mise en place), la V14 n'a pas de scène vue : `game.combat` y est nul.
- `ui.ARGON.bind` d'Argon 5 et 6 ne fait rien si l'acteur et le jeton sont déjà affichés : `openHud` et `openTokenHud`
  redessinent alors le HUD.
- `effect.isTemporary` ne compte plus les états sans durée, et le mode de jet est le réglage `core.messageMode`
  (`public`, `gm`…), plus `core.rollMode`.
- Argon 6 ouvre au MJ un dialogue de choix du style, qui prend le clavier : `seed.ts` le marque comme vu.
- Onglet des états d'Argon 5/6 : `conditions.spec.ts`. Style compact d'Argon 6 refusé (décision de l'humain, #101 :
  `src/argon/style.ts`) : `styles.spec.ts`.

### Modules de règles (Stormlight, Mistborn) : toujours depuis la source

L'instance du service de bancs a déjà ces modules : les bancs ne téléchargent rien, ils les activent. Pour `npm run demo` :

Décision de l'humain (#24) : toute instance de test ou de recette **lancée ici** qui a besoin d'un module de règles le **télécharge
depuis la source en ligne à sa mise en place**, à chaque fois, comme l'humain le fait. Une copie locale des modules de
règles, hors du dépôt, ne sert qu'à l'analyse (elle peut être incomplète ou en retard) : ne pas la lier.

La procédure est `installModules` (`tests/e2e/premium.ts`), à réutiliser :

1. Instance de test neuve : sa licence, au compte de l'humain, donne droit aux contenus premium achetés. Ni la clé
   ni `license.json` ne sont lus.
2. Une session MJ attend la fin de la migration du monde neuf, puis le ferme (`game.shutDown()`) : sans mot de passe
   d'administration, la page de connexion refuse de le faire.
3. Sur `/setup` : `game.getPackages({ type: 'module' })`, vérifier `owned` pour un paquet `protected`, puis
   `game.installPackage({ type: 'module', id, manifest })` avec le `manifest` de la liste (dernière version).
4. Rouvrir le monde (`game.post({ action: 'launchWorld', world })`), puis cocher les modules.

Les adresses de téléchargement donnent accès au contenu : ne pas les écrire dans un journal. Identifiants :
`cosmere-rpg-<stormlight|mistborn>-<handbook|worldguide>`. Il faut le réseau ; compter environ une minute pour les deux
modules Stormlight. Le contenu reste dans les données de l'instance (sous la racine du lanceur).

### Monde réaliste (`npm run demo`, `npm run test:e2e:stormlight`)

Ce dépôt est public : rien des modules de règles n'y entre, ni fichier, ni texte, ni image, ni capture (celles des essais
vont dans `test-results/`, ignoré). `npm run test:e2e` n'en dépend pas.

- Le monde : « Héros démo » (ascendance, culture, voie du guerrier et ses talents, armes, packs d'actions), « Radieux
  démo » (Marchevent : voie radieuse, surges, talents, actions de Fulgiflamme, marche et vol), un chanteur en forme de
  guerre, un en forme agile et un boss importés tels quels du bestiaire, combat Advanced Encounters démarré, « Joueur
  démo » propriétaire des deux personnages. Les objets des personnages viennent du Handbook ; chacun tient deux armes
  (un jeu tenable), les autres restent dans l'inventaire ; la vitesse de vol est fixée par le script.
- `npm run test:e2e:stormlight` : essais de `tests/e2e/realistic/`, par le service de bancs.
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
- Arrêter `hud-demo` : `tests/e2e/lanceur/instance.ps1 arreter -Nom hud-demo` (`supprimer` pour l'effacer).
- Fork d'Advanced Encounters (#91) : `$env:DEMO_ENCOUNTERS_MANIFEST = '<manifeste>'` l'installe par son manifeste à la
  place de la dernière release du fork, pour `npm run demo`.
- Recette d'une release publiée du HUD : `$env:DEMO_HUD_MANIFEST = '<manifeste>'` l'installe par son manifeste au lieu de
  lier `dist/` ; `$env:DEMO_LINK_MODULES = '<dossier>;<dossier>'` lie et active des modules en plus (le module d'essai
  de l'API du fork, `tests/e2e/test-module`).
- Mistborn : `$env:DEMO_UNIVERSE = 'mistborn'` (puis `npm run demo`) installe son Handbook et son World Guide et crée
  « Héros démo » et « Allomancien démo » (Fils-des-brumes : fer, acier, potin, avec leurs talents et une fiole de
  chacun), à « Joueur démo », un tueur de brumeux, un koloss vétéran et un boss assassin Fils-des-brumes importés tels
  quels, combat démarré.
- La liste des paquets de Foundry revient parfois vide (le serveur interroge foundryvtt.com et le client abandonne
  après 30 s) : la mise en place réessaie, ce qui peut durer plusieurs minutes.

### Essai à la main dans Foundry

Après `npm run build`, `tests/e2e/lanceur/instance.ps1 lancer -Nom <nom> -Module <worktree>\dist` (voir « Instance de
test »), puis `arreter` ou `supprimer` à la fin. Dans le monde `essai`, cocher Argon, Advanced Encounters et ce module.
