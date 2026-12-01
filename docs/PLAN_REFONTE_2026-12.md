# Plan de refonte Kodeks — décembre 2026

Suite de `AUDIT_UX_PRODUIT_2026-12-01.md`. Plan seulement : rien n'est codé
tant que l'utilisateur n'a pas validé la phase concernée.

## Cap produit (décision du 01/12/2026)

- **Cible** : les lecteurs en général, **avec un petit axe BD et mangas**.
- **Promesse** : une bibliothèque personnelle simple, gratuite, sans
  publicité ni réseau social, qui garde les données de l'utilisateur.
  Trouver un livre, l'ajouter, le retrouver, suivre sa lecture.
- **Axe BD et mangas** : séries et tomes visibles partout, regroupement par
  série dans la collection, tomes manquants. Pas une app réservée aux
  collectionneurs : un plus qui sert aussi aux sagas de romans.
- **Atout de démonstration** : la photo d'étagère, en test admin.

## Critères de qualité (valables pour chaque phase)

Une phase n'est terminée que si tout est vrai.

**Aucune fonction perdue** (consigne de l'utilisateur, 01/12/2026) : la
refonte reprend tout ce qui existe — parcours, boutons, fonctions admin dont
la photo d'étagère. Référence : `INVENTAIRE_FONCTIONS_2026-12.md`, coché à la
fin de chaque phase ; une ligne non reprise bloque la publication.

**Identité validée** (01/12/2026) : direction « moderne et graphique, ancrée
dans le livre » (maquette `maquettes/phase0-identite.html`) ; logo = le
pictogramme Kodeks actuel à 76 % dans un carré noir à arrondi moyen (21 %)
avec le signet rouge (`maquettes/phase0-logo.html`) ; polices E : Gloock
(titres), Literata (texte et chiffres), Albert Sans (boutons, étiquettes)
(`maquettes/phase0-polices.html`). **Couleurs (01/12/2026)** : l'encre sert
à agir (boutons pleins, sélection) ; le rouge de rubrique est réservé à
l'identité (signet, onglet actif, lettrine, tome, progression) ; les
informations sont neutres ; seules les erreurs sont rouges, avec une icône.

**Parcours**
- L'utilisateur sait toujours où il est, ce qui se passe et comment revenir.
- Bouton Retour visible sur chaque écran secondaire, et le bouton Retour du
  téléphone fait la même chose.
- Logo et nom cliquables vers l'accueil, sans perdre un brouillon (ou en
  prévenant).
- Aucune impasse : une action impossible (visiteur) explique pourquoi et
  propose la suite, puis reprend là où on en était.
- États vides utiles (« Votre collection est vide : scannez votre premier
  livre »), jamais un écran blanc.

**Interface**
- Retour visuel sur tout ce qui est interactif : survol, appui, actif,
  désactivé, chargement.
- Une seule couleur d'action principale par écran ; les autres en contour
  ou en lien.
- Cibles tactiles d'au moins 44 px ; lisible à 375 px de large.
- Liens externes dans un nouvel onglet (`target="_blank"`, `rel="noopener"`).
- Bouton « retour en haut » sur les pages longues.
- Formulaires : espaces retirés, champ manquant → focus, défilement et
  message à côté du champ.
- Messages discrets et visibles, jamais un gros bandeau qui mange l'écran.
- Thèmes clair et sombre vérifiés tous les deux ; contraste AA.
- Pas d'ornements décoratifs façon « esthétique IA » (traits, éclats).

**Code**
- TypeScript strict, aucun `any` ajouté, lint et typecheck propres.
- Composants courts et réutilisables ; plus de nouveaux écrans dans `App.tsx`.
- Tests unitaires des règles (statuts, tri, séries…) et **tests de parcours**
  dans un vrai navigateur pour les parcours clés.
- Aucun secret dans Git ; pas de service payant sans accord.

**Vérification et livraison**
- Testé en vue mobile **et** sur ordinateur avant de dire « fini ».
- Captures avant / après montrées à l'utilisateur.
- Un commit par phase, publication après accord, journal à jour
  (`JOURNAL.md`, `Cerveau/journal.md`).

## Méthode

1. **Maquette d'abord** : pour chaque phase visible, je montre où et
   comment (captures ou maquette interactive), l'utilisateur valide.
2. Je code, je teste (unitaires + parcours + vue mobile).
3. Je montre le résultat en local, puis je publie après accord.

## Phase 0 — Fondations (prérequis, peu visible)

Sans elle, chaque amélioration serait refaite deux fois.

- **Identité visuelle** : couleur de marque et couleur d'action, typographie
  des titres, échelle d'espacements, rayons, ombres ; jetons Tailwind
  (`@theme`) en clair et en sombre. Logo lisible en petit, nom « Kodeks »
  visible. *Maquette à valider avant tout.*
- **Composants communs** : bouton (principal, secondaire, lien, danger, avec
  tous les états), carte, champ de formulaire avec message d'erreur,
  fenêtre accessible (focus, Échap, Retour du téléphone), panneau du bas sur
  mobile, état vide, notification, **couverture de livre** avec couverture
  générée quand l'image manque (titre et auteur sur un fond coloré).
- **Vraies pages** avec un routeur (React Router, gratuit) : `/`,
  `/recherche`, `/livre/:isbn`, `/collection`, `/bibliotheques`,
  `/reglages`, `/admin`. Le bouton Retour du téléphone fonctionne et chaque
  page a son adresse.
- **Découpe de `App.tsx`** (4 700 lignes, 62 états) en pages et services ;
  sans changer le comportement.
- **Tests de parcours** avec Playwright (gratuit) : recherche visiteur,
  fiche, ajout après connexion (compte de test), scan saisi à la main.

## Phase 1 — Parcours visiteur

- **Accueil** : nom visible, promesse claire, un seul bouton principal
  (« Scanner un livre »), recherche bien lisible (« Titre, auteur ou
  ISBN »), exemples de recherches, aperçu de ce qu'on obtient.
- **Résultats** : liste compacte sur mobile (petite couverture, titre,
  auteur, éditeur, année, série et tome) ; plus de cases pour les visiteurs ;
  langue en clair (« Français ») ; chargement progressif.
- **Fiche livre complète** : couverture, titre, auteurs, série et tome,
  éditeur, date, pages, collection, résumé (« lire la suite »), genres,
  ISBN, sources ; action principale adaptée (« Ajouter à ma collection »,
  « Déjà dans votre collection »).
- **Connexion en contexte** : « Créez un compte pour ajouter *ce livre* »,
  puis ajout automatique et confirmation ; bouton Google conforme à sa
  charte ; fermeture facile au pouce.
- **Bandeau de confidentialité** compact.

## Phase 2 — Navigation de l'utilisateur connecté

- Barre d'onglets en bas sur mobile : **Accueil · Scanner · Ma collection ·
  Plus** ; en-tête avec libellés sur ordinateur.
- Logo vers l'accueil sans rechargement, en gardant la saisie en cours.
- Déconnexion rangée dans Réglages, avec confirmation.
- Premier lancement : un écran d'accueil court (3 étapes) puis l'état vide
  de la collection qui guide vers le premier scan.

## Phase 3 — Collection

- Affichage au choix : **grille de couvertures** ou liste compacte.
- **Tri** : ajout récent, titre, auteur, série, année.
- Recherche dans la collection et filtres revus (panneau du bas sur mobile,
  nombre de résultats, « tout effacer »).
- **Statuts simplifiés** : À lire · En cours · Lu · Abandonné (« Non lu »
  fusionné avec « À lire » à la lecture des données, sans réécrire la base).
- **Bilan de lecture** : livres lus cette année, en cours, par mois
  (recharts est déjà installé).
- Sélection multiple seulement en mode « Sélectionner ».
- Correction de la pastille « Physique » sans couleur.

## Phase 4 — Fonctions utiles à tous les lecteurs

- **Liste d'envies** (statut « Envie »), partageable par lien en lecture
  seule (règles Firestore à prévoir).
- **Prêts** : à qui, depuis quand, rappel visuel au-delà d'un délai.
- **« Je l'ai déjà ? »** : scan express qui répond oui ou non (et pour une
  série : « tome manquant »), sans rien ajouter.

## Phase 5 — Axe BD et mangas

- Série et tome affichés sur les cartes et la fiche (données BnF déjà là).
- **Regroupement par série** dans la collection (« One Piece — 34 tomes »).
- **Tomes manquants** d'une série (« manquent 12 et 15 »), avec ajout direct.
- Tri par série puis numéro de tome.

## Phase 6 — Finitions

- Accessibilité (lecteur d'écran, clavier, contrastes), animations
  discrètes, performances (images, chargement), textes relus.
- Pages légales et pied de page aux cibles tactiles conformes.
- Photo d'étagère : intégrée au nouveau design, toujours réservée à l'admin.

## Ordre et validations

| Phase | Ce que l'utilisateur valide avant le code |
|---|---|
| 0 | Identité visuelle (maquette), choix du routeur et de Playwright |
| 1 | Maquette accueil, résultats, fiche, connexion |
| 2 | Maquette de la navigation |
| 3 | Maquette collection et bilan |
| 4 | Liste des fonctions retenues |
| 5 | Maquette série et tomes manquants |
| 6 | — |

Points à trancher avant la phase 4 : liste d'envies partageable (lien
public) ou privée seulement ; rappels de prêt affichés dans l'app seulement
(pas de notifications, le forfait gratuit n'en a plus).
