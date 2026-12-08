# Idées pour les prochaines mises à jour

Liste tenue à jour par Claude au fil des échanges avec Gwen (référente).
Rien ici n'est fait tant que ce n'est pas passé dans le journal des versions (onglet Plus).
Une idée est développée sur le site de test, validée par Gwen, puis mise en ligne.

Légende : 🟢 prête à faire · 🟡 à préciser avec Gwen · ⚪ à l’étude · 🧪 en test sur le site de test

## Stock et mouvements
- ⚪ **Transfert d'un cabinet à un autre** : écarté pour l'instant (seul le retour vers la réserve existe), à reprendre si les remplacements le demandent.
- ⚪ **Retour fournisseur** : sortir de la réserve un article défectueux ou une erreur de livraison, avec un motif ; écarté pour l'instant.
- 🟡 **Inventaire par Excel des cabinets** : aujourd'hui, le fichier de comptage n'existe que pour la réserve.

## Commandes et factures
- 🟢 **Import de factures d'autres fournisseurs** : GACD et Megadental sont reconnus ; envoyer à Claude une facture PDF d'Ali Express, 3M, Septodont, Promodentaire, Embout.fr… pour l'ajouter.
- ⚪ **Envoi de la commande au fournisseur** (email préparé ou lien vers son site) depuis l'écran Commandes.

## Comptes et sécurité
- 🟡 **Refuser les codes trop simples** (123456, 000000, suites, chiffres identiques) pour les assistantes.
- ⚪ **Message d'erreur plus précis** quand le service des comptes ne répond pas (afficher la cause technique).

## Sauvegarde
- 🟡 **Importer une sauvegarde** : recharger dans l'appli un fichier Excel de sauvegarde (onglet Plus), pour restaurer les données après un problème. À préciser : tout remplacer ou seulement une partie (fiches, stock, fournisseurs), et qui a le droit de le faire.

## Ergonomie
- 🧪 **Gestion de stock en six rubriques, liens partout, recherche unique, accueil « À faire »** — en ligne depuis la 2.4.7.
- 🟡 **Relier des articles entre eux** : produit équivalent ou de remplacement (même produit chez deux fournisseurs, autre taille). À préciser avec Gwen.
- 🟢 **Depuis la fiche article : « Ajouter à une commande »** (ouvrir la commande en cours du fournisseur ou en créer une) et lien vers la courbe des prix.
- 🧪 **Meilleure ergonomie sur téléphone (type iPhone)** — en test sur le site de test (version 2.1) : écrans plus adaptés au petit écran et au pouce (onglets, boutons, listes, barre du bas), affichage sur l'écran d'accueil comme une application. À préciser avec Gwen à partir de captures des écrans gênants.

## Suivi et pilotage
- ⚪ **Statistiques de consommation** par article et par cabinet (mois par mois), pour ajuster les seuils.
- ⚪ **Rappel automatique de sauvegarde** par email ou notification, en plus du bandeau sur l'accueil.

## Evydent Direction (contrôle des dentistes)
- ✅ **Evydent Direction** — en ligne depuis la 2.4.17 (8 décembre 2026) : saisie des contrôles, compte rendu et mail, suivi des praticiens. Migration 038 passée sur les deux bases.
- 🟡 **Compte du Dr Djian** : à créer dans Evydent (Réglages › Équipe), avec un rôle d'équipe sans aucun droit sur le stock, puis accès « Praticien » dans Direction › Réglages.
- 🟡 **Code supplémentaire** à l'ouverture (comme la comptabilité), si l'on veut protéger davantage les données patients.
- ⚪ **Date de naissance depuis Doctolib** : la liste de l'agenda ne la donne pas ; à compléter à la main ou par Claude depuis la fiche patient.
- ✅ **Reprise du tableau** des premiers contrôles (Dr Maarek, visites du 07/12/2026) faite dans la base réelle.
- 🟡 **Nom du Dr Bruno** : « VELOSO Bruno » dans Doctolib, « Dr Bruno Santos » dans Direction : à confirmer avec Sandy.
- ⚪ **Outil séparé** (nouveau dépôt + site Netlify « Evydent Direction ») : marche à suivre dans direction/LISEZMOI.md.

## Notes techniques (pour Claude)
- Fonction Supabase `equipe` : la créer directement sous le nom `equipe` (renommer une fonction ne change pas son adresse), et désactiver « Verify JWT ».
- Toute évolution de la base = nouvelle migration numérotée (007, 008…), appliquée sur Dev puis sur Prod avant la fusion dev → main.

## Planning (idées pour plus tard)
- 🧪 **Occupation des cabinets** (tuile sur l'accueil, cabinet habituel par dentiste, cabinet du jour) — en ligne depuis la 2.4.7 ; migration 030 à lancer sur les deux bases.
- ⚪ Occupation des cabinets : vue mois, export, et alerte sur l'accueil quand deux dentistes sont prévus dans le même cabinet.
- Routine de fin de mois (rapport d'organisation, § 5C) : 5 questions une par une pour préparer le mois suivant (jours fixes des dentistes et mercredi de Dr Sacha, congés des praticiens, exceptions CFA des apprenties, congés des assistantes, jours fériés).
- Mode dégradé (§ 5B) : en cas d'absence imprévue, proposer d'abord l'assistante en Admin / Sté ce jour-là.
- Vue mois et impression / PDF du planning.
- Rapprochement avec le pointage (arrivée / départ réels) si l'appli de pointage est intégrée un jour.

