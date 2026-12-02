# Inventaire des fonctions de Kodeks — référence de la refonte

Établi le 01/12/2026, avant la refonte, à partir du code (`src/App.tsx`,
`src/components/`, `src/services/`). **Règle** : la refonte ne retire rien.
Chaque ligne doit avoir sa place dans le nouveau parcours ; à la fin de chaque
phase, on coche ce qui a été repris et testé. Une fonction volontairement
modifiée ou fusionnée est écrite ici, avec l'accord de l'utilisateur.

Colonne « Phase » : où la fonction est reprise (voir `PLAN_REFONTE_2026-12.md`).

## 1. Visiteur et accueil

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Accueil | Titre, phrase d'accroche, « Scanner un livre », « Ajouter manuellement » | 1 | ✔ |
| Recherche unifiée | Modes « ISBN » et « Texte », bouton Scanner dans la barre, effacer la saisie | 1 | ✔ (un seul champ, ISBN reconnu tout seul ; choix ISBN / Texte retiré, validé le 01/12) |
| Recherche ouverte aux visiteurs | Avec limite d'usage et message dédié (`showCatalogLimitMessage`) | 1 | ✔ |
| États de recherche | « Recherche en cours… », « Recherche indisponible » + Réessayer, « Aucun résultat » | 1 | ✔ |
| Résultats paginés | Précédent / Suivant, 10 par page | 1 | ✔ (« Voir plus » par 10, validé le 01/12) |
| Sélection multiple des résultats | Cocher plusieurs résultats, « Tout désélectionner », ajout groupé (connecté) | 1 | ✔ (mode « Sélectionner plusieurs », connecté seulement) |
| Pastille « Dans la collection » | Sur les résultats déjà possédés | 1 | ✔ |
| Fiche livre | Couverture, titre, auteurs, résumé (« voir plus »), éditeur, publication, pages, genre, catégories, ISBN | 1 | ✔ (complète : série, éditeur, pages, collection, langue, genres, sources) |
| Lien direct vers une fiche | Adresse `?book=ISBN` partageable | 0 (routeur : `/livre/:isbn`) | ✔ (`/livre/:isbn`) |
| « Retour aux résultats » | Depuis la fiche | 1 | ✔ (et bouton Retour du téléphone) |
| « Se connecter pour ajouter » | Visiteur sur une fiche | 1 | ✔ (connexion qui rappelle le livre, ajout automatique ensuite) |
| Ajout manuel préparé hors connexion | La saisie est gardée pendant la connexion puis reprise | 1 | ✔ |
| Couvertures de secours | Plusieurs sources, récupération d'image (`useImageRecovery`) | 0 (composant couverture) | ✔ (`BookCover`, couverture composée) |

## 2. Compte

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Connexion Google | | 1 | ✔ (bouton à la charte) |
| Connexion e-mail / mot de passe | Inscription avec nom d'utilisateur | 1 | ✔ |
| Mot de passe oublié | Envoi du lien, « Retour à la connexion » | 1 | ✔ |
| Liens légaux dans la connexion | Confidentialité, mentions légales | 1 | ✔ |
| Déconnexion | Aujourd'hui dans l'en-tête ; passera dans Réglages avec confirmation | 2 | ✔ (dans Réglages, avec confirmation) |
| Supprimer mon compte | Confirmation en tapant « SUPPRIMER », suppression complète des données | 2 (Réglages) | ✔ (Réglages → Données) |
| Apparence | Automatique / Clair / Sombre | 2 (Réglages) | ✔ (Réglages, et bouton dans l'en-tête sur ordinateur) |

## 3. Ajout de livres

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Choix du mode de scan | Scan unique / Scan par lot | 2 | ✔ (refait à l'étape 4, + « Je l'ai déjà ? ») |
| Scanner ISBN (caméra) | Zone de visée, aide et conseils, activer/désactiver la caméra, saisie ISBN de secours | 2 | ✔ (refait le 02/12 : viseur, conseils, couper/rallumer, flash, saisie ISBN) |
| Scan par lot | Pile temporaire, « Déjà scanné ! », retirer de la pile, réinitialiser, valider le lot | 2 | ✔ (refait le 02/12 : pile en vignettes, retirer, « Tout retirer », « Valider le lot ») |
| Confirmation après scan | « Livre détecté » : auteur, éditeur, ISBN, résumé, Ajouter / Annuler | 2 | ✔ (refait le 02/12 : « Livre détecté », Ranger dans, Ajouter / Scanner un autre) |
| Confirmation d'ajout groupé | Métadonnées chargées, livres non trouvés signalés, choix de bibliothèques | 2 | ✔ (refait le 02/12 : livres inconnus signalés en neutre, note facultative, Ranger toute la pile) |
| Ajout manuel | Titre, auteur, ISBN, éditeur, année, pages, description, genre, couverture personnalisée | 2 | ✔ (formulaire commun refait, série et tome en plus, saisie gardée pendant la connexion) |
| Choix des bibliothèques à l'ajout | « Ajouter à une bibliothèque (optionnel) » | 2 | ✔ (pastilles « Ranger dans » communes) |
| **Import d'une étagère en photo (admin)** | Caméra intégrée ou fichiers, consignes, contrôle flou/sombre, analyse OpenAI, 2e passe en gros plan, statuts Prêt / À vérifier / Non résolu / Déjà présent, choix de l'édition, recherche corrigée, coût par photo, « Reprendre les photos » | 6 (design) — fonction gardée telle quelle | ✔ (écran admin refait le 02/12, logique inchangée) |

## 4. Collection

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Ma collection | Grille, pagination, état vide « Aucun livre pour le moment » | 3 | ✔ (page `/collection`, grille ou liste, « Voir plus » par 40) |
| Recherche dans la collection | | 3 | ✔ (accents ignorés, série comprise) |
| Filtres | Statut, type, genres, bibliothèques, année (de/à), pages (min/max), favoris ; Réinitialiser / Appliquer ; état « Aucun livre ne correspond » | 3 | ✔ (panneau, « Voir N livres », « Tout effacer ») |
| Vue par bibliothèque | Choix de la bibliothèque affichée | 3 | ✔ (pastilles) |
| Mode sélection | Bouton « Sélectionner » et appui long sur une carte ; suppression groupée ; ajout groupé à des bibliothèques | 3 | ✔ (bouton et appui long ; Ranger…, Retirer) |
| Fiche d'un livre possédé | Statut de lecture, type (Physique / Numérique / Audio), bibliothèques, note personnelle, tags | 3 | ✔ (`/collection/:isbn`) |
| Changer le statut / type | Directement depuis la fiche | 3 | ✔ |
| Favoris | Filtre « Favoris uniquement / Non favoris » | 3 | ✔ (« coup de cœur » désormais réglable sur la fiche) |
| Modifier un livre | Tous les champs, genre (suggestions ou genre personnalisé), couverture : changer, supprimer, restaurer l'originale | 3 | ✔ (formulaire commun refait : tous les champs, série, tome, bibliothèques, couverture) |
| Retirer de la collection | Avec confirmation | 3 | ✔ (avec confirmation) |
| Exports | CSV et PDF, toute la collection ou par bibliothèque | 3 | ✔ (fenêtre « Exporter » : CSV et PDF, tout ou par bibliothèque) |
| Bibliothèques | Créer, modifier, supprimer ; nom, icône, couleur ; badges sur les livres | 3 | ✔ (refaites : créer, modifier, supprimer avec confirmation, couleur, icône) |
| Statuts | Non lu, À lire, En cours, Lu, Abandonné → simplifiés (« Non lu » fusionné à « À lire »), **à valider** | 3 | ✔ (4 statuts affichés, « Non lu » lu comme « À lire », données inchangées) |

## 5. Administration (réservée à l'admin)

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Menu Admin | Importer une étagère, Annonces, Utilisateurs | 2 (onglet Plus) | ✔ (onglet « Plus » sur téléphone, menu de l'en-tête sur ordinateur) |
| Annonces | Créer, modifier, supprimer ; type (info, avertissement, succès, erreur), affichage (bandeau, fenêtre, les deux), priorité, public (tous / admins) | 6 | ✔ (écran admin refait le 02/12 ; validation au champ, interrupteur En ligne / Masquée) |
| Affichage des annonces | Bandeau et fenêtre « Compris » côté utilisateur | 6 | ✔ (bandeau fin neutre, rouge seulement pour un incident ; fenêtre « Compris ») |
| Gestion des utilisateurs | Statistiques, répartition Google / e-mail, recherche, filtres (méthode, activité), détails d'un compte, rafraîchir | 6 | ✔ (écran admin refait le 02/12 ; graphiques remplacés par des barres de répartition, filtres cumulables) |

## 5 bis. Nouveautés de la refonte (étape 4)

| Fonction | Détail | Phase | Repris |
|---|---|---|---|
| Liste d'envies | `/envies`, partage par lien `/envies/partage/:jeton` (règle Firestore à déployer) | 4 | ✔ |
| Prêts | Prêter, rendu, rappel après 30 jours, pastille « Prêtés » | 4 | ✔ |
| « Je l'ai déjà ? » | Scan express : oui / série commencée / non | 4 | ✔ |
| Choix du mode de scan | Refait (3 choix) | 4 | ✔ |

## 6. Application et cadre légal

| Fonction actuelle | Détail | Phase | Repris |
|---|---|---|---|
| Hors ligne | Bandeau « Hors ligne », actions qui demandent le réseau bloquées avec message | 0 | ✔ (02/12 : pastille « Hors ligne » lue aussi sur téléphone, messages exacts et neutres) |
| Installation PWA | « Installer l'app » | 2 | ✔ (bouton discret + Réglages) |
| Mise à jour du service worker | `sw.ts` | 0 | ✔ (02/12 : « Nouvelle version prête · Recharger », recherche de mise à jour au retour sur l'app, rechargement auto si un morceau de l'ancienne version manque) |
| Consentement | Bandeau, « Refuser les statistiques » / « Accepter », « Gérer mes choix » ; statistiques seulement après accord | 1 (bandeau compact) | ✔ (bandeau compact) |
| Pied de page | GregDev, mentions légales, confidentialité, version | 6 | ✔ (refait plus tôt ; pages légales au même style, avec Retour et logo vers l'accueil) |
| Pages légales | Mentions légales, Confidentialité | 0 (vraies pages) | ✔ (routeur) |
| Notifications | Toasts avec barre de temps, messages en ligne (`InlineNotice`) | 0 (composants communs) | ✔ (02/12 : notification neutre, rouge seulement en erreur avec icône, durée qui ne repart plus à chaque rendu ; messages en ligne = `Notice`) |
| Retour en haut | Page et fenêtres | 0 | ✔ |
| Gestion d'erreur | « Oups, une erreur s'est produite », recharger / réessayer | 0 | ✔ (02/12 : écran « Un écran a planté », Réessayer / Recharger, rassure sur les livres) |

## Vérification à chaque phase

- Parcourir les lignes de la phase et les tester réellement (mobile et ordinateur, clair et sombre).
- Tests de parcours (Playwright) pour : recherche visiteur, fiche, connexion puis ajout, scan saisi à la main, ajout manuel, filtres, modification d'un livre, export, suppression avec confirmation.
- Toute ligne non reprise bloque la publication de la phase.
