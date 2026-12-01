# Étude de concurrence Kodeks — décembre 2026

Rédigée le 01/12/2026, session de réflexion (aucune modification de code).
Complète la section « Idée produit » de `AUDIT_UX_PRODUIT_2026-12-01.md`, dont le
panorama du marché était écrit de mémoire.

**Limites.** Recherche web du 01/12/2026. La plupart des informations viennent
des sites des éditeurs et des fiches App Store : les promesses de précision ne
sont pas vérifiées et les prix changent souvent. Aucune de ces applis n'a été
testée en main. Les points non confirmés sont marqués « à vérifier ».

## 1. Réponse courte : quelqu'un fait-il déjà la photo d'étagère ?

**Oui, et beaucoup.** Ce n'est plus une idée inédite : au moins une dizaine
d'applis le proposent fin 2026, et **LibraryThing** l'a lancé le 13/11/2026.
En revanche, d'après ce qui est publié, **aucune ne le fait en français, pour la
BD et le manga, avec séries et tomes, gratuitement**. C'est là que Kodeks peut
se placer.

| Appli | Comment | Qualité annoncée | Prix | Plateformes | Français / BD |
|---|---|---|---|---|---|
| [LibraryThing — Shelf Detector](https://blog.librarything.com/2026/11/shelf-detector-turn-photos-into-a-virtual-bookshelf/) | Modèle maison entraîné sur des dos photographiés et étiquetés à la main (pas un chatbot généraliste), puis rapprochement avec le catalogue LibraryThing ; trie : possédés, pas possédés, doublons, non identifiés | Bêta ; ne distingue pas encore bien les éditions, rate les dos au bord de la photo | Non indiqué | Web | Non mentionnés |
| [Better Bookshelf](https://betterbookshelf.co/bookshelf-scanner) | Photo envoyée à OpenAI via leur serveur ; position de chaque dos marquée sur la photo (vert sûr / rouge à vérifier) ; « retrouver sur l'étagère » surligne le livre dans la photo | Leur test : 88 trouvés, 7 à reprendre sur une étagère chargée | 50 livres gratuits ; illimité 29,99 $ une fois (6 scans inclus) ; 6 scans pour 10 $ | iOS, Android | Non mentionnés |
| [Hylle](https://hylle.app/) | Détection des dos sur le téléphone, lecture titre/auteur ; plan des étagères par pièce ; prêts avec rappels | ~50 livres par photo, ~30 s | Gratuit pour essayer ; Pass 59,99 €/an (scans renouvelés chaque mois) | iOS, Android | Non mentionnés (site en anglais) |
| [TitleEntry](https://titleentry.com/ai-bookshelf-scanner) | Jusqu'à 300 livres par photo, 20 photos en lot ; auto-validation des correspondances sûres ; export Excel/MARC | Édition choisie selon l'éditeur lu sur le dos | Essai 7 jours, puis payant (tarifs non lus) | Web installable | **Livres français cherchés dans les catalogues nationaux** ; BD non mentionnée |
| [BookScout](https://getbookscout.com/) | « Shazam des étagères » : notes, résumés, recommandations | Non chiffrée | 3 scans/mois gratuits ; Pro 19,99 $/an | Non précisées | Non |
| [ShelfWise](https://www.shelfwise.io/) | Lecture des dos et rapprochement avec des bases de livres | Non chiffrée | 5 scans/jour gratuits | — | Non |
| [Velato](https://www.velato.app/bookshelf-scan-app) | Balayage vidéo de l'étagère | « Dépend de l'éclairage » | Gratuit (aucun plan payant affiché) | iOS, Android | Non |
| [Shelf Scan](https://apps.apple.com/us/app/shelf-scan-book-spine-scanner/id6754824642) | Photo → titres, tri par note | Un avis : 13 trouvés sur 15, 9 justes | Gratuit | iOS | Français annoncé, fiche en anglais seulement |
| [Bookshelf Scanner: Spines](https://apps.apple.com/us/app/bookshelf-scanner-spines/id6757425414), [Librisync](https://librisync.com/features/bookshelf-scanner), [ShelvesAI](https://shelvesai.com/books), [Check Yo Shelf](https://checkyoshelf.com/), [Spines](https://spinesapp.com/) | Même principe ; Check Yo Shelf et Spines visent la revente (eBay, friperies) | Non vérifiée | Divers | Divers | Non |
| [bookshelf-scanner (GitHub)](https://github.com/suxrobgm/bookshelf-scanner) | Open source : YOLO découpe les dos, Moondream2 les lit | Projet démonstration | Gratuit | — | Non |
| Google Lens, ChatGPT, Gemini (usage général) | On peut leur montrer une photo d'étagère et demander la liste | Bonne lecture, mais rien n'est enregistré ni rapproché d'un catalogue | Gratuit dans certaines limites | Toutes | Oui pour la langue, non pour la gestion |

**Ce qu'on retient :**
- La technique est devenue banale : un grand modèle de vision (souvent OpenAI) ou
  un modèle maison lit les dos, puis un catalogue fait le rapprochement. Kodeks
  utilise la même recette, avec deux atouts : la deuxième passe en gros plan sur
  les dos incertains, et la BnF pour les éditions françaises.
- Presque toutes ces applis sont **anglophones**, visent le roman, et **font
  payer le scan** (quota gratuit de 3 par mois à 5 par jour, ou packs). Le coût
  de l'IA par photo est réel pour tout le monde.
- **Aucune ne parle de BD, de manga, de séries ni de tomes manquants.** Une
  étagère de mangas (dos fins, numéro de tome isolé, même titre répété 40 fois)
  est le cas où une lecture générique se trompe le plus, et celui où le
  rapprochement série + tome apporte le plus.
- La seule qui cite les livres français (TitleEntry) est un outil payant
  orienté inventaire professionnel.

## 2. Panorama des applis de bibliothèque

| Appli | Scan ISBN | Photo d'étagère | Séries / tomes manquants | Prêts | Envies | Prix | Plateformes | Public, force en français / BD |
|---|---|---|---|---|---|---|---|---|
| [Gleeph](https://www.gleeph.com/gleeph-app) | Oui, principal mode d'ajout | Non | Non | Non trouvé | Oui (PAL) | Gratuit, achats intégrés | iOS, Android | Lecteurs français, réseau social de lecture. [Wikipédia](https://fr.wikipedia.org/wiki/Gleeph) mentionne un redressement judiciaire au 10/11/2026 (à vérifier) |
| [Babelio](https://apps.apple.com/FR/app/id1449315145) | Oui | Non | Non | Non trouvé | Pense-bête | Gratuit | iOS, Android, web | Communauté de critiques françaises, très forte en notoriété ; gestion de bibliothèque simple |
| Goodreads | Oui | Non | Séries basiques | Non | Oui | Gratuit, avec publicité | iOS, Android, web | Plus grande communauté, anglophone ; appli jugée vieillissante ([comparatif](https://bestbooktracker.com/best-book-tracker-2026)) |
| [StoryGraph](https://www.achriom.com/blog/best-book-tracking-apps/) | Oui | Non | Non | Non | Oui | Gratuit ; Plus 49,99 $/an | iOS, Android, web | Suivi de lecture et statistiques, anglophone |
| [LibraryThing](https://blog.librarything.com/2026/11/shelf-detector-turn-photos-into-a-virtual-bookshelf/) | Oui | **Oui (bêta, nov. 2026)** | Séries oui | Non | Oui | Gratuit | Web, iOS | Catalogueurs passionnés, anglophone, interface datée |
| [Libib](https://libib.com/pricing) | Oui | Non | Non | Payant (Pro 9 $/mois) | Non | Gratuit jusqu'à 5 000 articles | iOS, Android, web | Catalogue simple, aussi petites bibliothèques |
| [BookBuddy](https://apps.apple.com/FR/app/id395150347) | Oui | Non | Non | Oui | Oui | Gratuit limité, 10 $ une fois | iOS | Gestion de bibliothèque, exports |
| Bookshelf (SquidBit) | Oui | Non trouvé | Non | Oui | Oui | Gratuit ; ~20 $/an ou ~45 $ à vie ([source](https://bestbooktracker.com/best-book-tracker-2026), à vérifier) | iOS | Gestion de bibliothèque |
| [CLZ Books / CLZ Comics](https://clz.com/comics/barcode-scanner) | Oui | Non | **Oui (comics)** | Oui | Oui | ~20 $/an chacun | iOS, Android, web | Collectionneurs, très complet, anglophone, comics US |
| [BDGest / Bedetheque](https://www.bdgest.com/logiciel) | Oui (mobile) | Non | **Oui** | Oui | Oui | Gratuit limité à 500 albums, puis payant | Web, iOS, Android | **Référence BD franco-belge**, base Bedetheque très riche ; interface de logiciel ancien |
| [Mangacollec](https://constantin-blog.eu/2021/01/25/mangacollec-application-gestion-bibliotheque-manga/) | Oui | Non | **Oui** | Oui | Oui | Gratuit, option payante pour le suivi de lecture ([2024](https://bulles-et-onomatopees.blogspot.com/2024/10/comment-gerer-sa-collection-de-manga.html), à vérifier) | Web, iOS, Android | **Référence manga en France** |
| [bdBuzz](https://apps.apple.com/fr/app/bdbuzz/id410804963) | Oui | Non | Oui | Oui | Oui | Collection sous abonnement | iOS | BD/manga ; note faible (2,2/5) |
| Handy Library, Book Catalogue | Oui | Non connu | — | Oui | — | — | Android | Rien trouvé de récent : non vérifié |
| Readwise | — | — | — | — | — | Payant | — | Hors sujet : surlignages de lecture numérique, pas une bibliothèque physique |
| Amazon | Scan de produit | Non (achat, pas inventaire) | Suggère les tomes suivants à acheter | — | Oui | — | — | Hors sujet comme gestionnaire ; c'est le réflexe « je l'ai déjà ? » qui manque |

## 3. Positionnement de Kodeks

### Ce qui le distingue vraiment

1. **La combinaison**, pas la photo seule : photo d'étagère + catalogue français
   (BnF, série, tome, collection) + BD et manga + gratuit, sans publicité ni
   réseau social. Personne ne réunit ces quatre points.
2. **Les tomes manquants à partir d'une photo** : photographier une étagère de
   One Piece et lire « 1 à 98, manquent 47 et 52 ». BDGest et Mangacollec font
   les tomes manquants, mais tome par tome ou par code-barres ; les scanners
   d'étagère, eux, ignorent les séries. C'est la démonstration à mettre en avant.
3. **Simple et sans compte social** : face à Gleeph et Babelio (réseaux de
   lecteurs) et à BDGest (logiciel complet mais austère), une appli légère,
   installable depuis le navigateur.
4. **Pas d'installation** (PWA) : la plupart des concurrents sont des applis de
   magasin ; seuls TitleEntry et Librisync passent aussi par le navigateur.

### Ce qui manque (comparé aux concurrents)

- Tomes manquants affichés par série (la donnée BnF arrive, l'écran n'existe pas).
- Mode « je l'ai déjà ? » en librairie (scan qui répond oui / non / tome manquant).
- Prêts et liste d'envies (Hylle, BookBuddy, CLZ, BDGest, Mangacollec les ont).
- Position du livre sur la photo (« retrouver sur l'étagère » de Better
  Bookshelf) : la boîte par dos prévue dans le schéma enrichi le permettrait.
- Base BD très fine : Bedetheque reste bien plus riche que la BnF pour les
  éditions BD (variantes, tirages) ; pas d'API, donc ne pas chercher à rivaliser.
- Mesure de la qualité : aucun chiffre interne (dos trouvés, justes, coût par
  photo). Les concurrents en publient peu, mais il en faut un pour décider.

### Risques

| Risque | Pourquoi | Piste |
|---|---|---|
| **Coût OpenAI par photo** | Une photo en haute définition + la deuxième passe = deux appels de vision. Tous les concurrents font payer ou limitent le scan (3/mois, 5/jour, 6 pour 10 $). Le prix exact du modèle utilisé n'est pas vérifié | Mesurer le coût réel à partir de `usage` (déjà prévu) sur 10 photos réelles avant toute ouverture |
| **Abus** | La fonction ouverte à tous peut vider le budget en quelques jours | Quota par compte et par jour, contrôle côté serveur, plafond de dépense mensuel chez OpenAI |
| **Promesse « gratuit »** | Le cap produit dit gratuit ; la photo a un coût direct par usage | Voir modèle ci-dessous |
| **Concurrence qui arrive** | LibraryThing vient de lancer la fonction ; d'autres ajouteront la BD | Aller vite sur le créneau français BD/manga + séries, où la donnée BnF est un vrai avantage |
| **Données personnelles** | Une photo d'étagère montre l'intérieur d'un logement et part chez OpenAI | Le dire clairement (comme Better Bookshelf), ne pas conserver la photo, retirer les métadonnées EXIF |
| **Droits sur les couvertures BnF** | Réutilisation commerciale soumise à licence | À trancher avant toute monétisation (déjà noté) |
| **Qualité sur les mangas** | Dos fins, typographie japonaise, même titre répété | Tester d'abord sur ce cas ; c'est aussi l'argument de vente |

### Modèle économique : trois options

| Option | Pour | Contre |
|---|---|---|
| **A. Réservé à l'admin** (aujourd'hui) | Aucun coût, aucun risque | La fonction phare reste invisible |
| **B. Quota gratuit** (ex. 3 photos par mois et par compte, plafond global mensuel) | Fidèle à la promesse « gratuit » ; montre la démonstration ; coût maîtrisé | Il faut un plafond global et un message clair quand il est atteint |
| **C. Gratuit + option payante** (photos supplémentaires, en packs comme Better Bookshelf plutôt qu'en abonnement) | Couvre le coût ; les packs collent à un usage ponctuel (on scanne sa bibliothèque une fois, puis de temps en temps) | Paiement à mettre en place ; question des couvertures BnF ; s'éloigne de « tout gratuit » |

## 4. Recommandations

1. **Ne plus dire « personne ne fait ça »**, ni dans l'audit ni en
   communication. Dire plutôt : « la première à le faire pour les BD, les mangas
   et les livres français, avec les tomes manquants ».
2. **Mesurer avant d'ouvrir** : 3 photos réelles (romans, BD, mangas) →
   dos trouvés, justes, coût par photo. C'est déjà le plan de vérification de la
   session principale ; y ajouter le coût de la deuxième passe.
3. **Priorité produit** : l'écran « séries et tomes manquants » relié à la
   photo, puis le mode « je l'ai déjà ? ». Les prêts et envies ensuite.
4. **Ouverture progressive** : option B (petit quota gratuit avec plafond global
   et quota côté serveur) quand le coût par photo est connu ; garder C en
   réserve.
5. **Surveiller** LibraryThing (Shelf Detector), Better Bookshelf et Hylle, et
   tester soi-même Better Bookshelf et LibraryThing sur une étagère de mangas
   pour comparer à Kodeks.

## Sources principales

- LibraryThing, [Shelf Detector](https://blog.librarything.com/2026/11/shelf-detector-turn-photos-into-a-virtual-bookshelf/), 13/11/2026
- [Better Bookshelf](https://betterbookshelf.co/bookshelf-scanner), [Hylle](https://hylle.app/), [TitleEntry](https://titleentry.com/ai-bookshelf-scanner), [BookScout](https://getbookscout.com/), [ShelfWise](https://www.shelfwise.io/), [Velato](https://www.velato.app/bookshelf-scan-app), [Shelf Scan](https://apps.apple.com/us/app/shelf-scan-book-spine-scanner/id6754824642), [Librisync](https://librisync.com/features/bookshelf-scanner), [bookshelf-scanner sur GitHub](https://github.com/suxrobgm/bookshelf-scanner)
- [Gleeph](https://www.gleeph.com/gleeph-app), [Gleeph sur Wikipédia](https://fr.wikipedia.org/wiki/Gleeph), [Babelio sur l'App Store](https://apps.apple.com/FR/app/id1449315145)
- [Libib, tarifs](https://libib.com/pricing), [CLZ Comics](https://clz.com/comics/barcode-scanner), [BDGest, le logiciel](https://www.bdgest.com/logiciel), [Mangacollec (2021)](https://constantin-blog.eu/2021/01/25/mangacollec-application-gestion-bibliotheque-manga/), [gestion d'une collection manga (2024)](https://bulles-et-onomatopees.blogspot.com/2024/10/comment-gerer-sa-collection-de-manga.html)
- Comparatifs : [bestbooktracker.com](https://bestbooktracker.com/best-book-tracker-2026), [achriom.com](https://www.achriom.com/blog/best-book-tracking-apps/)
