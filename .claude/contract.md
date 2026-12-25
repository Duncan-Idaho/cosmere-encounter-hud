---
contract: 1
delivery: preproduction
merge: auto
close:
  default: agent
central: false
---

# Contrat du projet

Ce fichier est importé par le `CLAUDE.md` du dépôt (ligne `@.claude/contract.md`) : toute session ouverte ici le lit.

## Livraison

Une session livre jusqu'à la publication : PR vers `main`, fusion, et au besoin une release GitHub **stable** (procédure
dans le README). Ce module ne publie pas de pré-release (#109), **sauf** pour le passage à Cosmere Enhanced System (#156,
décision de l'humain du 2026-12-24, « Pré-versions d'abord ») : des pré-releases `0.9.0`, `0.9.1`…, jamais `latest`,
jouées sur un monde de test ; puis `1.0.0`, stable, seulement avec son accord et le même jour que les majeures
d'Advanced Encounters et d'Advanced Cards.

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
