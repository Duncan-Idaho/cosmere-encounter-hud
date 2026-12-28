---
contract: 1
delivery: preproduction
merge: auto
close:
  default: agent
central: false
publish:
  commands:
    - run: gh release create
      label: Publier une release sur GitHub
---

# Contrat du projet

Ce fichier est importé par le `CLAUDE.md` du dépôt (ligne `@.claude/contract.md`) : toute session ouverte ici le lit.

## Livraison

Une session livre jusqu'à la publication : PR vers `main`, fusion, et au besoin une release GitHub **stable** (procédure
dans le README). Ce module ne publie pas de pré-release (#109).

Publier une fois la PR fusionnée et la CI de `main` verte, quand le travail change ce que reçoit une
installation (code, manifeste, langues, packs) ; sinon, pas de release. La commande :
`gh release create v<version> --target main --title v<version> --generate-notes`.
La clé `publish` de l'en-tête le prévoit : une fois accordée par l'humain dans la web du gouverneur, la
session publie sans redemander. La commande se lance depuis le clone du dépôt, sans `--repo` ni `-R`.

## Validation

`npm run build`, `npm run typecheck`, `npm run lint` et `npm test` verts en local, puis la CI verte. Un changement
visible en jeu est essayé dans une instance de test ; ce qui n'a pas pu l'être est dit dans l'issue.

## Fusion

La session fusionne elle-même sa PR, sans `--admin`, **après** la CI verte : `gh pr checks <n> --watch`, puis
`gh pr merge <n> --merge`. Pas de `--auto` : `main` n'exige aucune vérification, donc `--auto` fusionnerait sans attendre
la CI. Si la CI échoue, corriger et pousser.

## Fermeture

La session ferme l'issue quand sa PR est fusionnée et la CI verte. Les issues `close:human` restent ouvertes.

## Quand solliciter l'humain

- Décision irréversible ou structurante (format des données, identifiants publics), exigence ambiguë.
- Recette en jeu avec ses joueurs (#11).
- Sinon, décider seul et écrire la décision dans l'issue.

## Modèles

Opus pour une conception ou un arbitrage délicat ; Sonnet pour le travail courant.
