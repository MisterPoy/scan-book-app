# Audit Kodeks : parcours, design et idée produit — 1er décembre 2026

Complète `AUDIT_2026-12-01.md` (fonctionnement, sécurité, PWA). Aucune
modification de code : analyse et propositions seulement.

## Méthode et limites

- Parcours visiteur joué en production en vue mobile (375 px) : accueil,
  bandeau de confidentialité, recherche « Le Petit Prince », fiche d'un
  résultat, fenêtre de connexion.
- Parcours connecté (collection, scan, bibliothèques, réglages) **lu dans le
  code** (`src/App.tsx`, composants), pas vu à l'écran : il faudrait une
  session connectée pour le confirmer.

## 1. Parcours utilisateur

### Visiteur (première visite)

| Constat | Effet | Proposition |
|---|---|---|
| L'accueil dit « Découvrez et gérez votre collection » sans montrer ce que fait Kodeks ni pourquoi l'utiliser ; le nom « Kodeks » n'apparaît pas sur mobile (logo seul) | Le visiteur ne sait pas où il est ni ce qu'il gagne à créer un compte | Nom visible à côté du logo ; une phrase de promesse concrète (« Scannez vos livres, retrouvez-les, ne rachetez plus un tome en double ») ; 3 vignettes d'exemple sous la recherche |
| Sous les boutons, l'écran est vide, puis le pied de page | Page qui paraît inachevée | Zone d'exemples : recherches suggérées (« One Piece », « Astérix »), capture de collection |
| Texte d'aide de la recherche coupé : « ISBN ou titre/aute… » | Déjà signalé | « Titre, auteur ou ISBN » |
| Deux boutons d'action de styles différents (dégradé bleu-violet / violet plein), aucun n'est clairement le principal | Hiérarchie floue | Un seul bouton principal « Scanner un livre », « Ajouter à la main » en lien secondaire |
| « Ajouter manuellement » est proposé au visiteur alors que l'ajout exige un compte | Impasse | Montrer ce que ça fait, puis demander le compte au moment d'enregistrer |
| Résultats : une carte par écran (couverture pleine largeur) ; 34 résultats = 4 pages de 10, chacune très longue | Comparer des éditions est pénible sur téléphone | Liste compacte : petite couverture à gauche, titre, auteur, éditeur, année, série/tome |
| Cases « Tout sélectionner » visibles pour un visiteur | Action sans but pour lui | Masquer la sélection multiple hors connexion |
| Langue affichée « FRE » sur un livre, « FR » sur l'autre | Détail incohérent | Afficher « Français » |
| La fiche d'un livre ne montre que couverture, titre, auteur | Le catalogue a désormais éditeur, date, pages, série, tome, résumé : rien n'est montré | Fiche complète (c'est ce qui donne envie de s'inscrire) |
| « Se connecter pour ajouter » ouvre une fenêtre de connexion sans rappel du livre ; après connexion, rien n'indique que le livre sera ajouté | L'élan est perdu | « Créez un compte pour ajouter *Le Petit Prince* » puis ajout automatique après connexion |
| Fenêtre de connexion : bouton Google vert, croix de fermeture collée au bord | Bouton Google non conforme à sa charte ; fermeture difficile au pouce | Bouton Google blanc avec logo ; croix dans la fenêtre, zone de 44 px |
| Bandeau de confidentialité : un tiers de l'écran | Déjà signalé | Version compacte sur 2 lignes |

Points positifs : la recherche est rapide, l'adresse d'une fiche est partageable
(`?book=ISBN`), « Retour aux résultats » existe, bouton « retour en haut »
présent, refus des statistiques en un clic.

### Utilisateur connecté (d'après le code)

| Constat | Effet | Proposition |
|---|---|---|
| Tout est une seule page : collection, bibliothèques, réglages, admin s'ouvrent en fenêtres par-dessus l'accueil | Le bouton Retour du téléphone ne ferme pas les fenêtres ; pas d'adresse propre à « ma collection » ; impossible d'ajouter un raccourci direct | Vraies pages (`/collection`, `/bibliotheques`, `/livre/:isbn`) avec historique |
| Sur mobile, l'en-tête n'affiche que des icônes (collection, bibliothèques, admin, réglages, déconnexion), sans texte | La collection, cœur de l'app, est une icône parmi cinq | Barre d'onglets en bas : Accueil · Scanner · Ma collection · Plus |
| Le logo recharge toute la page (`window.location.reload()`) | Perte de l'état en cours (recherche, sélection, saisie) | Retour à l'accueil sans rechargement, en préservant le brouillon |
| Déconnexion en un appui, sans confirmation, à côté des autres icônes | Déconnexion par erreur | La ranger dans Réglages |
| Collection en une colonne de grandes cartes sur mobile, sans tri | Avec 300 livres, retrouver un titre devient long | Grille de couvertures ou liste compacte au choix ; tri (ajout récent, titre, auteur, série) |
| Statuts « Non lu » et « À lire » coexistent | Différence peu claire | « À lire », « En cours », « Lu », « Abandonné » (+ « Envie » si liste d'envies) |
| Filtre « Physique » : classe `bg-brown-100` inexistante dans Tailwind | Pastille sans couleur | Corriger (ambre, par exemple) |

## 2. Design

- **Identité** : thème sombre bleu nuit cohérent, mais générique (dégradés
  bleu-violet très « modèle d'app »). Kodeks n'a pas d'univers propre :
  pas de couleur de marque, pas de typographie de titre, logo peu lisible
  en petit.
- **Hiérarchie** : trop de boutons pleins de couleurs différentes (bleu,
  dégradé, violet, vert Google). Proposition : une couleur d'action unique,
  les autres actions en contour ou en lien.
- **Densité** : les écrans mobiles sont aérés mais peu informatifs (une carte
  par écran). Une bibliothèque se parcourt par les couvertures : la grille de
  couvertures est l'image naturelle du produit.
- **Couvertures absentes** : le carré gris « Couverture indisponible » est
  propre ; on peut faire mieux avec une couverture générée (titre + auteur
  sur un fond coloré), comme un vrai dos de livre.
- **Cible tactile** : liens du pied de page et du bandeau sous 32 px (déjà
  signalé).
- **Thème** : l'icône « écran » du sélecteur de thème est peu parlante ; un
  libellé ou une icône soleil/lune.

## 3. Idée produit

### Ce que Kodeks est aujourd'hui

Un inventaire de bibliothèque personnelle : recherche, scan, statuts de
lecture, bibliothèques, exports. Gratuit, sans publicité, installable.

### Le marché (de mémoire, à vérifier)

Gleeph (appli française, scan, communauté), Babelio (critiques, communauté),
Goodreads et StoryGraph (suivi de lecture, anglophones), Libib (catalogue
gratuit). Sur le suivi de lecture et la communauté, Kodeks ne gagnera pas
contre eux.

### Là où Kodeks peut se distinguer

Le **collectionneur** plutôt que le lecteur : celui qui possède beaucoup de
livres physiques, surtout **BD et mangas**, et qui veut savoir ce qu'il a.

1. **Import d'une étagère en photo** (déjà en test) : personne ne fait ça
   bien ; c'est la démonstration qui fait dire « waouh ».
2. **Séries et tomes manquants** : la BnF donne désormais la série et le
   numéro. « One Piece : 1 à 98, manquent 47 et 52 » ; c'est exactement ce
   qu'un collectionneur de mangas veut.
3. **« Je l'ai déjà ? » en librairie** : un mode scan express qui répond
   seulement oui / non / tome manquant, sans rien ajouter. Évite les achats
   en double (l'information existe déjà dans les résultats de recherche).
4. **Prêts** : à qui j'ai prêté quel livre, depuis quand.
5. **Liste d'envies** partageable (anniversaires, Noël).
6. Catalogue français solide (BnF) : avantage réel sur les applis
   anglophones.

### Questions à trancher

- Pour qui en priorité : les lecteurs en général, ou les collectionneurs
  BD/manga ?
- Kodeks reste-t-il un projet vitrine GregDev, ou vise-t-il de vrais
  utilisateurs (et un jour un revenu) ? Cela change la priorité entre
  finition visuelle et nouvelles fonctions, et la question des licences
  (couvertures BnF : usage non commercial gratuit, commercial sous licence).
- La photo d'étagère a un coût OpenAI par photo : la réserver à l'admin,
  l'offrir en quota limité, ou en faire une fonction payante ?

### Décision de l'utilisateur (01/12/2026)

Cible prioritaire : **les lecteurs en général, avec un petit axe BD et
mangas** (précisé ensuite ; plan détaillé dans `PLAN_REFONTE_2026-12.md`). Conséquences :

- positionnement : une bibliothèque personnelle **simple, gratuite, sans
  publicité ni réseau social**, qui garde les données de l'utilisateur ; on
  ne concurrence pas Babelio ou Gleeph sur la communauté ;
- priorité au parcours de base (trouver, ajouter, retrouver, suivre sa
  lecture) plutôt qu'aux fonctions de collectionneur ;
- statuts de lecture simplifiés et petit bilan (« 12 livres lus cette
  année ») ;
- prêts, liste d'envies et « Je l'ai déjà ? » restent utiles à tous ;
- séries et tomes manquants : bonus, utile aussi pour les sagas de romans,
  plus en tête de liste ;
- photo d'étagère : atout de démonstration, à garder en test.

## 4. Ordre conseillé (gain / effort)

Ordre revu pour la cible « lecteurs en général » : 1 à 6 inchangés, puis
statuts simplifiés et bilan de lecture, liste d'envies et prêts, mode « Je
l'ai déjà ? », identité visuelle ; séries et tomes manquants en dernier.
Ordre initial :

1. **Fiche livre complète** pour tous (données déjà disponibles) — fort / faible.
2. **Liste de résultats compacte** sur mobile, sans cases pour les visiteurs — fort / faible.
3. **Accueil qui explique** : nom visible, promesse, un bouton principal,
   exemples — fort / faible.
4. **Connexion en contexte** avec ajout automatique du livre — moyen / faible.
5. **Navigation par onglets** et vraies pages avec bouton Retour du téléphone
   — fort / moyen (découpe de `App.tsx`).
6. **Collection en grille de couvertures + tri** — fort / moyen.
7. **Séries et tomes manquants** — fort / moyen (si la cible collectionneur est retenue).
8. **Mode « Je l'ai déjà ? »** — moyen / faible.
9. Identité visuelle propre (couleur, titre, couvertures générées) — moyen / moyen.
