# Réflexion : migrer Kodeks sur un VPS (version 2, 02/12/2026)

Document de réflexion uniquement : aucun code modifié, aucune action sur un
serveur ni sur le DNS, rien de commité. Aucune valeur de secret ici, seulement
les noms des variables.

Historique : la v1 (01/12/2026) comparait deux scénarios sur le VPS OVH de
Singapour. La v2 (02/12/2026) tient compte :
- de l'orientation de l'utilisateur : **Firebase seulement pour la connexion**,
  les données sur un serveur à lui ;
- de l'achat d'un **nouveau VPS Hostinger à Paris** (Ubuntu 24.04 LTS, clé SSH
  dédiée `vps-paris`, sans CloudPanel, Coolify, Monarx ni Docker Manager) ;
- de l'achat du domaine **kodeks-app.tech** (gratuit la 1re année,
  renouvellement le 02/12/2027 à 59,99 €/an) ;
- de la **refonte** en cours sur la branche `refonte-2026-12` (non publiée) ;
- de la consigne : **la migration se fait après la mise en ligne de la
  refonte**, pas en même temps.

## 1. Point de départ

### Kodeks aujourd'hui (branche `main`, en ligne)

| Brique | Où | Remarques |
|---|---|---|
| Frontend PWA (React 19, Vite, Workbox) | Vercel, https://scan-book-app.vercel.app | en-têtes de sécurité et repli SPA dans `vercel.json` |
| `/api/catalog/search` | fonction Vercel | BnF, Google Books, Open Library ; limiteur et cache **en mémoire par instance** |
| `/api/admin/shelf-scan` | fonction Vercel | OpenAI vision, admin ; vérifie le jeton Firebase (`src/server/firebaseIdToken.ts`, sans SDK admin) |
| Connexion | Firebase Auth (e-mail + Google ; popup, redirection en secours) | gratuit |
| Données | Firestore, forfait Spark | `users/{uid}/collection`, `users/{uid}/libraries`, `user_profiles`, `announcements`, `user_consents`, `notification_history` |
| Sécurité des données | `firestore.rules` | chacun ne lit et n'écrit que sous son uid ; admin = claim `admin: true` |
| Couvertures personnelles | dans le document livre (`customCoverUrl`, JPEG base64) | pas de Storage |
| Hors ligne | persistance IndexedDB de Firestore + précache Workbox (`src/sw.ts`) | |
| Mesure d'audience | `@vercel/analytics` (selon consentement) | ne marche que sur Vercel |

### Ce que la refonte change pour l'hébergement (branche `refonte-2026-12`)

- **Vraies adresses** avec React Router (`src/AppRoutes.tsx`) : `/livre/:isbn`,
  `/collection`, `/collection/:isbn`, `/envies`, `/envies/partage/:jeton`,
  `/mentions-legales`, `/confidentialite`, `/atelier` (dev), et `*` vers l'app.
  Le serveur doit renvoyer `index.html` pour toute adresse qui n'est ni un
  fichier ni `/api/*` ni `/__/*`, sinon un lien partagé ou un rechargement donne
  une erreur 404.
- **Listes d'envies partagées** : nouvelle collection `sharedWishlists`, lisible
  par tous (le jeton du lien sert de secret), écrite par son seul propriétaire
  (≤ 500 livres, champs bornés). Règle ajoutée dans `firestore.rules`, **pas
  encore déployée**.
- **Polices** Gloock, Literata, Albert Sans via `@fontsource` : elles sont
  incluses dans le build, servies depuis le site (`font-src 'self'` suffit) ;
  à mettre en cache long avec le reste de `/assets/` (noms à empreinte).
- **Nouveau logo, icônes PWA et couleurs du manifeste** (`vite.config.ts`).
- Service worker inchangé : sa route de navigation exclut déjà les adresses
  commençant par `/_` (donc `/__/auth/*`) et celles qui finissent par une
  extension.
- `vercel.json` inchangé.

### Le nouveau VPS (Hostinger, Paris)

Serveur vide, dédié aux projets **GregDev** (jamais Projet 420, qui reste sur
le VPS OVH de Singapour). Paris règle le principal défaut relevé dans la v1 :
la latence vers l'Europe (Singapour ajoutait environ 150 à 250 ms par requête).
Les données personnelles restent en France, ce qui simplifie la page
Confidentialité.

À reproduire depuis le VPS OVH (qui a fait ses preuves) : Docker, Caddy (HTTPS
automatique), une app par dossier `/opt/apps/<app>/compose.yaml`, réseau
Docker `web`, sauvegarde nocturne rapatriée sur I: et C:, dépôt Git privé sur
le serveur, sonde Uptime Kuma.

## 2. Architecture cible (orientation de l'utilisateur)

```
Téléphone (PWA)
  ├─ Firebase Auth ............ connexion seulement, remet un jeton d'identité
  └─ HTTPS ─> Caddy (VPS Paris, kodeks-app.tech)
                ├─ /            fichiers de dist/ (repli index.html pour les routes)
                ├─ /__/auth/*   relais vers scanbook-27440.firebaseapp.com
                └─ /api/*  ──>  conteneur « kodeks-api » (Node)
                                  ├─ vérifie le jeton (firebaseIdToken.ts, déjà écrit et testé)
                                  ├─ ne lit et n'écrit que les lignes de user_id = jeton.sub
                                  ├─ catalogue, photo d'étagère (déjà écrits)
                                  └─ PostgreSQL (conteneur, réseau interne, jamais exposé)
Couvertures personnelles : fichiers sur le disque, servis par Caddy avec cache
```

Sauvegarde : `pg_dump` nocturne + dossier des couvertures, rapatriés sur I: et
C: par une tâche planifiée Windows, comme Projet 420.

## 3. Pourquoi en deux temps (A puis B)

Le chemin conseillé passe par deux bascules distinctes :

- **A : déménager le site et les deux fonctions** sur le VPS Paris, sous
  `kodeks-app.tech`, en gardant Firestore. Pour l'utilisateur final, le seul
  changement visible est **l'adresse**. Changer d'adresse, c'est changer
  d'« origine » pour le navigateur : la PWA installée, la session de connexion,
  le thème, le consentement et le cache hors ligne ne suivent pas. Il faut se
  reconnecter et réinstaller l'icône. Les données, elles, restent dans
  Firestore : rien n'est perdu.
- **B : déménager les données** de Firestore vers PostgreSQL, sur la même
  adresse. Pour l'utilisateur, rien ne change à l'écran.

Faire les deux d'un coup mélangerait deux sources de panne (adresse et
données) et rendrait le retour arrière difficile. Séparées, chaque bascule
se teste et s'annule seule.

## 4. Ce que chaque étape demande

### A : site et fonctions sur le VPS

- Petit adaptateur Node pour les deux handlers `api/` (ils n'utilisent que
  `request.method/headers/body` et `response.status().json()`).
- `getClientIp` : lire l'IP transmise par Caddy (aujourd'hui elle suppose
  Vercel). Le limiteur d'usage devient enfin efficace : un seul processus
  permanent au lieu d'instances qui se vident.
- Caddy :
  - repli SPA pour les routes de la refonte, sauf `/api/*`, `/__/*` et les
    fichiers ;
  - en-têtes de `vercel.json` recopiés (CSP, HSTS, `nosniff`,
    `Permissions-Policy`…), en retirant les adresses Vercel Analytics ;
  - `sw.js` et `index.html` sans cache ; `/assets/*` (dont les polices) en
    cache d'un an, `immutable` ;
  - relais `/__/auth/*` vers `scanbook-27440.firebaseapp.com`.
- **Connexion Firebase sur le nouveau domaine** :
  - ajouter `kodeks-app.tech` aux domaines autorisés de Firebase Auth ;
  - mettre `VITE_FIREBASE_AUTH_DOMAIN` à `kodeks-app.tech` (grâce au relais
    `/__/auth`), ce qui rend la connexion Google par redirection fiable sur
    Safari et Chrome, qui bloquent le stockage tiers ;
  - ajouter `https://kodeks-app.tech/__/auth/handler` aux adresses de
    redirection du client OAuth Google (console Google Cloud).
- Mesure d'audience : `@vercel/analytics` ne fonctionne plus hors Vercel. Le
  retirer, ou le remplacer plus tard par un outil auto-hébergé **propre à
  GregDev** (pas le conteneur `analytics` de Projet 420).
- `firestore.rules` : la règle `sharedWishlists` doit être déployée avec la
  mise en ligne de la refonte, indépendamment de la migration.
- Après la bascule : faire rediriger `scan-book-app.vercel.app` vers
  `kodeks-app.tech` (redirection dans `vercel.json`), pour les favoris et les
  liens d'envies déjà partagés.

**Effort** : 1 à 2 sessions de code, plus la préparation du serveur.

### B : données dans PostgreSQL

1. Schéma : `users`, `books` (colonnes principales + `jsonb` pour le reste),
   `libraries`, `book_libraries`, `wishlist`, `loans`, `shared_wishlists`
   (jeton aléatoire long, lecture publique), `announcements`,
   `user_consents`, `covers`. Index sur `user_id` et l'ISBN.
2. API : livres (liste, ajout, modification, suppression, import en lot),
   bibliothèques, envies, prêts, partage public d'une liste, profil, annonces,
   consentements, suppression de compte, liste des utilisateurs pour l'admin.
3. **Sécurité réécrite** : les règles Firestore disparaissent. Chaque route
   vérifie le jeton, filtre par `user_id`, valide les champs reçus, réserve
   l'admin au claim `admin`. Le lien public d'une liste d'envies devient une
   route sans connexion, limitée en débit. Une route oubliée = fuite de
   données : des tests par route, comme `npm run test:rules` aujourd'hui.
4. Front : remplacer tous les appels Firestore par une couche `dataApi`. La
   refonte a déjà séparé l'app en pages et fonctionnalités, c'est le bon
   moment pour introduire cette couche (à recompter sur la branche publiée).
5. **Hors ligne à refaire** : la persistance Firestore (lecture et écritures
   en attente) disparaît. Il faut un cache local IndexedDB et une file
   d'écritures rejouée au retour du réseau. C'est le poste le plus risqué ;
   sans lui, Kodeks ne marche plus sans réseau.
6. Script de reprise des données : export Firestore avec la clé admin locale
   (`serviceAccountKey.json`, jamais envoyée en ligne), import PostgreSQL,
   comparaison des comptes (livres, envies, prêts par utilisateur).
7. Suppression de compte : en base côté serveur ; le compte Firebase Auth reste
   supprimé côté client.

**Effort** : de l'ordre de 6 à 10 sessions, avec Firestore en service jusqu'à
la bascule.

## 5. Comparaison rapide

| Critère | Aujourd'hui | Après A | Après B |
|---|---|---|---|
| Coût mensuel en plus | 0 € | VPS (déjà acheté) | idem |
| Limites Firebase Spark | s'appliquent (non atteintes) | idem | plus que la connexion, gratuite |
| Limite Vercel Hobby (usage non commercial) | s'applique | levée | levée |
| Limiteur d'usage | peu efficace | efficace | efficace |
| Latence (Paris) | bonne (CDN + Google) | bonne | bonne |
| Hors ligne | complet | complet | à reconstruire |
| Sauvegarde des données | **aucune** | **aucune** si on n'ajoute pas l'export | nocturne, rapatriée sur I: et C: |
| Sécurité | règles Firestore testées | + entretien du serveur | toute l'autorisation dans notre code |
| Disponibilité | gérée | dépend du VPS pour le site | dépend du VPS pour tout |
| Retour arrière | — | simple (Vercel reste en service) | possible tant que Firestore n'est pas vidé |

## 6. Le domaine : kodeks-app.tech ou kodeks.gregdev.tech ?

| | kodeks-app.tech | kodeks.gregdev.tech |
|---|---|---|
| Coût | 0 € jusqu'au 02/12/2027, puis **59,99 €/an** (les .tech coûtent cher au renouvellement chez tous les bureaux d'enregistrement, un transfert ne changerait pas grand-chose) | 0 € en plus, mais dépend de gregdev.tech (expire le 07/09/2027, **renouvellement automatique désactivé**) |
| Image | produit à part entière, plus crédible pour une app ouverte au public ; lien « Conçu par GregDev » en pied de page pour la vitrine | « démo du portfolio » ; met en avant GregDev à chaque visite |
| Indépendance | Kodeks pourrait vivre, être cédé ou changer d'hébergeur sans toucher à gregdev.tech | lié à la marque GregDev |
| Changer plus tard | coûteux : nouvelle origine, chaque utilisateur se reconnecte et réinstalle | idem |

Le point décisif : **on ne change pas d'adresse une PWA à la légère**. Il faut
choisir une fois pour toutes, avant la bascule A.

**Recommandation** : partir sur **kodeks-app.tech**. L'étude de concurrence
positionne Kodeks comme un vrai produit ouvert au public, et le domaine est
déjà payé pour un an. Condition : accepter environ 60 €/an à partir de
décembre 2027 (soit 5 €/mois). Si ce coût n'est pas acceptable à terme, mieux
vaut partir **dès maintenant** sur `kodeks.gregdev.tech` que migrer dans un an.
Dans les deux cas, renouveler gregdev.tech avant le 07/09/2027, puisque c'est
la marque GregDev.

En complément gratuit : `kodeks.gregdev.tech` peut rediriger vers
kodeks-app.tech.

### Mise à jour du 02/12/2026 : d'autres extensions vérifiées

Laisser expirer kodeks-app.tech pour le racheter moins cher est déconseillé :
environ deux mois sans adresse (grâce puis rédemption), risque de rachat par
un tiers à la libération, et la promo ne vaut qu'un an. Le vrai levier est de
choisir **dès maintenant** une extension moins chère, avant que l'app vive sur
une adresse.

Vérification au registre public (RDAP) le 02/12/2026 :

| Domaine | État |
|---|---|
| **kodeks.fr** | **libre** (AFNIC : aucun domaine de ce nom) |
| kodeks-app.fr, kodeksapp.fr, monkodeks.fr | libres |
| kodeksapp.com, kodeks-app.com, getkodeks.com, monkodeks.com | libres |
| kodeks.com, kodeks.app, kodeks.net, kodeks.org, kodeks.io, kodeks.co | déjà pris |
| kodeks.eu, kodeks.be | non vérifiables par RDAP |

Prix d'un .fr chez Hostinger : environ **10,99 €/an** au renouvellement
(page Hostinger non datée, à confirmer sur la page de commande). Un .fr
demande un titulaire résidant dans l'Union européenne, et l'AFNIC masque par
défaut les données des particuliers.

**Recommandation révisée : prendre kodeks.fr** (environ 11 €/an contre
59,99 €/an, nom court et sans tiret, extension cohérente avec une app pensée
pour les livres français). kodeks-app.tech sert d'adresse d'essai pendant sa
première année gratuite, puis on le laisse expirer sans conséquence, puisque
l'app n'y aura jamais vécu.

## 7. Plan pas à pas, après la mise en ligne de la refonte

Les durées sont indicatives. Chaque étape attend l'accord de l'utilisateur
pour tout ce qui touche au serveur, au DNS ou à la production.

| # | Quand | Étape | Qui |
|---|---|---|---|
| 0 | Maintenant | Trancher le domaine (section 6) | Utilisateur |
| 1 | Refonte en ligne (Vercel) | Déployer la règle `sharedWishlists` avec la refonte ; vérifier la prod | Session refonte |
| 2 | Refonte en ligne + quelques jours | **Sauvegarde des données Firestore** : script d'export (clé admin locale) vers I: et C:, tâche planifiée Windows. Comble le seul vrai trou actuel, quelle que soit la suite | Agent (script), Utilisateur (accord pour la tâche planifiée) |
| 3 | Semaine 1 | **Préparer le VPS Paris** : raccourci SSH `vps-paris`, utilisateur non-root, connexion par clé seulement, pare-feu (22, 80, 443), mises à jour automatiques, Docker, Caddy, réseau `web` ; vérifier les sauvegardes et snapshots proposés par Hostinger (gratuits ou payants ?). Peut se faire pendant que la refonte se stabilise, puisque rien ne touche à l'app | Agent, étape par étape avec accord ; Utilisateur pour le panneau Hostinger |
| 4 | Semaine 1 | DNS chez Hostinger : `kodeks-app.tech` et `www` vers l'IP du VPS ; adresse de test `test.kodeks-app.tech` | Utilisateur (l'agent guide et vérifie la résolution) |
| 5 | Semaine 2 | **A en local** : adaptateur Node, `Dockerfile`, `compose.yaml`, configuration Caddy, retrait de Vercel Analytics ; tests (`npm test`, typecheck, lint, Playwright) | Agent |
| 6 | Semaine 2 | Firebase et Google : domaine autorisé, adresse de redirection OAuth `/__/auth/handler` | Utilisateur (consoles), l'agent guide |
| 7 | Semaine 2 | Variables serveur dans `/opt/apps/kodeks/.env` : `OPENAI_API_KEY`, `OPENAI_VISION_MODEL`, `GOOGLE_BOOKS_API_KEY`, `CATALOG_CONTACT_EMAIL`, `FIREBASE_PROJECT_ID` (+ facultatives `OPENAI_PRICE_INPUT_PER_MTOK`, `OPENAI_PRICE_OUTPUT_PER_MTOK`) ; les `VITE_FIREBASE_*` au build | Utilisateur dépose les valeurs (jamais dans le chat) |
| 8 | Semaine 2 | Déploiement sur `test.kodeks-app.tech` ; essais : connexion e-mail et Google, routes rechargées, lien d'envies partagé, catalogue, photo d'étagère, installation PWA, hors ligne ; vue mobile puis vrai téléphone | Agent puis Utilisateur |
| 9 | Semaine 3 | **Bascule A** : `kodeks-app.tech` en production, redirection de l'adresse Vercel, sonde Uptime Kuma, script de déploiement + dépôt privé sur le VPS, `REPRISE.md` à jour | Agent, avec accord |
| 10 | Semaines 4 à 8 | **B à côté** : schéma, API, couche `dataApi`, hors ligne, tests de sécurité par route, script de reprise ; essais complets sur l'adresse de test avec une copie des données | Agent |
| 11 | Après validation | **Bascule B** : figer les écritures quelques minutes, reprise finale des données, comparaison des comptes, ouverture. Firestore gardé en lecture seule quelques semaines | Agent, avec accord ; Utilisateur vérifie sa bibliothèque |
| 12 | 1 à 2 mois après | Décider de vider Firestore et de couper Vercel | Utilisateur |

**Retours arrière** :
- A : remettre l'ancienne adresse Vercel (toujours en service), arrêter le
  conteneur.
- B : rebrancher le front sur Firestore (gardé intact) et y reporter les
  écritures faites depuis la bascule, d'où l'intérêt d'une bascule courte et
  bien testée.

## 8. Mises en garde franches

- **Le hors-ligne est le vrai coût de B.** Si Kodeks doit marcher en librairie
  sans réseau, il faut le budgéter dès le départ, pas après.
- **Un seul serveur = un seul point de panne.** Avec B, si le VPS tombe, plus
  personne n'accède à ses livres (sauf le cache local). Sonde Uptime Kuma et
  sauvegarde testée (une vraie restauration, au moins une fois) sont
  indispensables.
- **Ne pas lancer A pendant que la refonte n'est pas stabilisée** : un bug
  pourrait venir de l'une ou de l'autre, impossible à démêler.
- Le prix de kodeks-app.tech (section 6) se décide maintenant, pas en 2027.

## 9. Question de décision

Prenez-vous **kodeks.fr** (environ 11 €/an) comme adresse définitive de
Kodeks ? Autres choix : kodeks-app.tech (59,99 €/an dès décembre 2027) ou
`kodeks.gregdev.tech` (gratuit).
