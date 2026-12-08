# Evydent Direction

Contrôle des plans de traitement et de la facturation des dentistes : saisie dossier par dossier,
compte rendu par praticien (mail prêt à copier), suivi de la progression.

Accès réservé (table `direction_acces`) : la responsable (« Direction ») et le dentiste référent (« Praticien »).
Patients : 3 premières lettres du nom et du prénom + date de naissance, jamais le nom complet.

## Ce qui appartient au module

| Élément | Où |
|---|---|
| Page | `direction/index.html` |
| Code | `direction/direction.js` (SOCLE copié d'Evydent + MODULE préfixe `dr` + DÉMARRAGE) |
| Styles propres | `direction/direction.css` (préfixe `.dr-`) |
| Base de données | `supabase/migrations/038_direction.sql` : tables `direction_*`, fonctions `direction_*` |

Le module n'utilise d'Evydent que :
- `css/app.css` (couleurs, boutons, écran de connexion, menu de gauche, fenêtres) ;
- `js/config.js` (adresse et clé publique Supabase, choix test / réel selon l'adresse du site) ;
- `assets/` (logo et icônes) ;
- la table `profils` et les comptes Supabase (même connexion qu'Evydent).

Il ne lit et n'écrit **aucune** table du stock, du planning ou de l'équipe.

## En faire un outil à part (nouveau dépôt + nouveau site Netlify)

1. Créer le dépôt GitHub (ex. `Evydent91/evydent-direction`).
2. Y copier : `direction/index.html` → `index.html`, `direction/direction.js`, `direction/direction.css`,
   `css/app.css`, `js/config.js`, `assets/logo-evydent.jpg`, `assets/icone-180.png`, `assets/icone-192.png`.
3. Dans `index.html` et `direction.js`, remplacer les chemins `../` par `./` (ou rien).
4. Dans `config.js`, adapter la règle test / réel à la nouvelle adresse (le site Netlify = base réelle).
5. Créer le site Netlify à partir du dépôt.
6. **Aucune donnée à déplacer** : le nouveau site lit les mêmes tables `direction_*` de la même base Supabase,
   avec les mêmes comptes. L'historique des contrôles est conservé.
7. Dans Evydent : retirer la tuile (`tuileDirection`, `chargerDirection` et l'action `direction` dans `js/app.js`)
   et le dossier `direction/`.

Si un jour la base doit être séparée aussi : exporter les 5 tables `direction_*` et la migration 038 vers un nouveau
projet Supabase ; il faudra alors recréer les comptes (identifiant + mot de passe) dans ce nouveau projet.
