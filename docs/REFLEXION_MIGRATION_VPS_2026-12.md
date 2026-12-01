# Réflexion : migrer Kodeks sur le VPS OVH (01/12/2026)

Document de réflexion uniquement : aucun code modifié, aucune action sur le
VPS, rien de commité. Contrainte posée par l'utilisateur : **garder Firebase
Auth**. Aucune valeur de secret ici, seulement les noms des variables.

## 1. Point de départ

### Kodeks aujourd'hui

| Brique | Où | Remarques |
|---|---|---|
| Frontend PWA (React 19, Vite, Workbox) | Vercel, https://scan-book-app.vercel.app | en-têtes de sécurité (CSP, HSTS…) et repli SPA dans `vercel.json` |
| `/api/catalog/search` | fonction Vercel | BnF, Google Books, Open Library ; limiteur d'usage et cache **en mémoire par instance** (`src/server/rateLimit.ts`) |
| `/api/admin/shelf-scan` | fonction Vercel | OpenAI vision, admin seulement ; vérifie le jeton Firebase avec `src/server/firebaseIdToken.ts` (sans SDK admin) |
| Authentification | Firebase Auth (e-mail + Google, popup puis redirection en secours, `src/components/login.tsx`) | gratuit |
| Données | Firestore, forfait Spark | `users/{uid}/collection` (livres), `users/{uid}/libraries`, `user_profiles`, `announcements`, `user_consents`, `notification_history` |
| Sécurité des données | `firestore.rules` | chacun ne lit et n'écrit que sous `users/{son uid}` ; admin = claim `admin: true` |
| Couvertures personnelles | dans le document livre (`customCoverUrl`, JPEG en base64, 400 px, < 700 Ko) | pas de Storage |
| Hors ligne | persistance IndexedDB de Firestore (`enableMultiTabIndexedDbPersistence`) + précache Workbox (`src/sw.ts`) | lecture et écriture hors ligne « gratuites » |

Accès aux données dans le code : 8 fichiers importent `firebase/firestore`
(`App.tsx` surtout, 4 735 lignes, plus `useUsers`, `accountDeletion`,
`announcements`, `consentManager`, `userProfiles`, `bookApi`). Environ 20
`getDocs`, 11 `setDoc`, 9 `deleteDoc`, 5 `updateDoc`, 5 `writeBatch`, 4
`addDoc`. Aucun `onSnapshot` : l'app ne dépend pas du temps réel, ce qui
simplifie une éventuelle sortie de Firestore.

### Ce que le VPS fait déjà (d'après `Cerveau/outils.md` et `decisions.md`)

- OVH, **Singapour**, Ubuntu, Docker ; apps dans `/opt/apps/<app>/compose.yaml`,
  derrière **Caddy** (HTTPS automatique) sur le réseau Docker `web`.
- PostgreSQL déjà en service pour Sensi et Trace (Projet 420).
- Sauvegarde nocturne (cron 3 h 30, `/opt/sauvegardes`, 14 jours, toutes les
  bases PostgreSQL) rapatriée chaque jour sur I: et C: par la tâche Windows
  « Sauvegarde VPS Projet 420 » (30 jours, empreintes vérifiées) ; dépôts Git
  privés `vps:/opt/depots/<app>.git`. Sauvegarde et snapshot OVH actifs.
- Uptime Kuma (alertes Telegram), accessible par tunnel SSH.
- Domaine **gregdev.tech** (Hostinger) pointé vers le VPS : c'est le bon
  domaine pour Kodeks (projet GregDev). Jamais mrpoy.online.

## 2. Les deux scénarios

### Scénario A : frontend et fonctions sur le VPS, Firestore gardé

**Architecture**

```
Téléphone ──HTTPS──> Caddy (VPS) ──> conteneur kodeks (Node)
                                       ├─ fichiers de dist/ (PWA)
                                       └─ /api/catalog/search, /api/admin/shelf-scan
Téléphone ──direct──> Firebase Auth + Firestore (inchangés)
```

Un seul conteneur Node (petit serveur qui sert `dist/` et branche les deux
handlers existants), ou Caddy qui sert `dist/` directement et un conteneur Node
pour `/api/*`. Adresse proposée : `kodeks.gregdev.tech`.

**Travail de migration (agent, en local d'abord)**

- Adapter les handlers : ils utilisent déjà une interface minimale
  (`request.method/headers/body`, `response.status().json()`), un adaptateur
  Node de quelques dizaines de lignes suffit ; le code métier ne bouge pas.
- `Dockerfile` + `compose.yaml` ; recopier les en-têtes de `vercel.json` dans
  Caddy (CSP, HSTS, `sw.js` sans cache, repli SPA).
- `getClientIp` : lire l'IP transmise par Caddy (aujourd'hui elle suppose
  Vercel) ; sinon tout le monde aurait l'IP de Caddy et partagerait la même
  limite.
- Procédure de déploiement : il n'y aura plus de déploiement automatique à
  chaque push. Deux options : script PowerShell « build + envoi » comme pour
  Projet 420 (dépôt privé `vps:/opt/depots/kodeks.git`), ou GitHub Actions avec
  une clé SSH dédiée. Recommandé : le script, déjà connu et sans service en plus.
- Firebase : ajouter `kodeks.gregdev.tech` aux domaines autorisés
  (console Firebase, Authentication > Paramètres). Bonus possible : servir
  `/__/auth/*` via Caddy et mettre `VITE_FIREBASE_AUTH_DOMAIN` sur le domaine
  propre, ce qui rend la connexion Google par redirection fiable sur Safari et
  Chrome (cloisonnement du stockage tiers) ; à faire dans un second temps.

**Effort** : faible, 1 à 2 sessions. Aucune réécriture des données ni des
règles.

### Scénario B : A + données dans PostgreSQL sur le VPS, Firebase Auth gardé

**Architecture**

```
Téléphone ──> Firebase Auth (connexion, jeton d'identité)
Téléphone ──HTTPS + jeton──> Caddy ──> API Kodeks (Node)
                                          ├─ vérifie le jeton (firebaseIdToken.ts)
                                          ├─ WHERE user_id = jeton.sub
                                          └─ PostgreSQL (conteneur, réseau interne)
Couvertures personnelles : fichiers sur disque servis par Caddy, ou colonne bytea
```

**Travail de migration**

1. Schéma SQL : `users`, `books` (colonnes principales + `jsonb` pour le
   reste), `libraries`, `book_libraries`, `announcements`, `user_consents`,
   `covers`. Index sur `user_id`, ISBN.
2. API REST complète : livres (liste, ajout, modification, suppression, import
   en lot), bibliothèques, profil, annonces, consentements, suppression de
   compte, liste des utilisateurs pour l'admin.
3. **Sécurité réécrite** : les règles Firestore disparaissent. Chaque route
   doit vérifier le jeton (déjà codé et testé : `verifyFirebaseIdToken`), filtrer
   par `user_id = sub`, valider les champs reçus (l'équivalent de
   `allowedUserProfileFields`), réserver l'admin au claim `admin`. Une seule
   route oubliée = fuite de données ; il faut des tests par route, comme les
   tests de règles actuels (`npm run test:rules`).
4. Front : remplacer les ~55 appels Firestore, surtout dans `App.tsx`, par une
   couche `dataApi`. C'est le plus gros poste, à faire de préférence après la
   refonte visuelle (en cours dans une autre session) pour ne pas se marcher
   dessus.
5. **Hors-ligne à refaire** : on perd la persistance IndexedDB de Firestore
   (lecture et écritures en attente). Il faudrait un cache local (IndexedDB) et
   une file d'écritures rejouée au retour du réseau, avec gestion des conflits.
   C'est le poste le plus risqué. Sans lui, Kodeks ne marche plus sans réseau
   (ex. scanner en librairie sans 4G).
6. Script de migration des données : export Firestore avec la clé admin locale
   (`serviceAccountKey.json`, jamais envoyée en ligne), import PostgreSQL,
   comparaison des comptes (nombre de livres par utilisateur).
7. Suppression de compte : supprimer en base côté serveur ; la suppression du
   compte Firebase Auth reste côté client (ou SDK admin sur le serveur, ce qui
   demanderait d'y déposer une clé de compte de service).

**Effort** : élevé, de l'ordre de 6 à 10 sessions, avec une période de double
fonctionnement.

## 3. Comparaison

| Critère | Aujourd'hui (Vercel + Firestore) | A | B |
|---|---|---|---|
| Coût | 0 € | 0 € de plus (VPS déjà payé) | 0 € de plus |
| Limites Spark évitées | — | aucune (Firestore inchangé) | toutes : 1 Gio stocké, 50 000 lectures, 20 000 écritures et 20 000 suppressions par jour, 10 Gio sortants par mois |
| Limites Vercel Hobby évitées | — | oui : usage non commercial seulement en Hobby, durée maximale des fonctions (à vérifier pour la photo d'étagère), cold starts | oui |
| Limiteur d'usage | par instance, se vide souvent | **un seul processus permanent : enfin efficace** | idem, et peut être stocké en base |
| Performances | CDN mondial, Firestore proche (région du projet à vérifier dans la console) | premier chargement et `/api` depuis Singapour : +150 à 250 ms par requête vers l'Europe ; ensuite la PWA est en cache | **chaque lecture/écriture de livre passe par Singapour** : sensible au quotidien |
| Hors ligne | complet (Firestore) | inchangé | à reconstruire |
| Sauvegardes | aucune sauvegarde des données Firestore aujourd'hui (Spark n'a pas les sauvegardes gérées) | idem pour les données ; le code est dans GitHub | **intégrées à la sauvegarde nocturne existante**, rapatriées sur I: et C: |
| Sécurité | règles Firestore testées | surface en plus : le conteneur (mises à jour, Caddy) | toute l'autorisation repose sur notre code |
| Confidentialité | données chez Google | idem ; logs d'accès sur un serveur hors UE | données personnelles stockées hors UE (Singapour) : page Confidentialité à mettre à jour |
| Disponibilité | gérée par Vercel et Google | dépend du VPS pour l'app (la PWA déjà installée continue de marcher hors ligne avec Firestore) | dépend entièrement du VPS |
| Retour arrière | — | **simple** : Vercel reste en place, on revient à l'ancienne adresse | difficile après bascule : il faut resynchroniser les données vers Firestore |

### Les limites Spark sont-elles un vrai problème ?

Pas aujourd'hui. Pour un usage personnel ou quelques utilisateurs, on est très
loin des quotas. Le point à surveiller : chaque ouverture relit toute la
collection (`getDocs` sur `users/{uid}/collection`), donc une lecture par
livre et par chargement ; et les couvertures personnelles en base64 gonflent les
documents (sortie réseau). Avec 1 000 livres et 30 ouvertures par jour, on
atteint 30 000 lectures/jour pour **un seul** utilisateur : c'est le seuil qui
rendrait B (ou une optimisation des lectures) intéressant. Une optimisation
locale (lire depuis le cache puis seulement les changements, via un champ
`updatedAt`) repousserait ce seuil sans migration.

## 4. Points d'attention communs

- **Singapour** : le VPS est loin des utilisateurs français. Pour A c'est
  acceptable (PWA en cache, API peu sollicitée) ; pour B c'est le principal
  inconvénient.
- **Identité** : `kodeks.gregdev.tech`, jamais sur un domaine ou un compte Mr
  Poyou ; le VPS héberge les deux identités, il faut garder des dossiers, bases
  et noms de conteneurs séparés (`/opt/apps/kodeks`).
- **Secrets côté VPS** : `OPENAI_API_KEY`, `OPENAI_VISION_MODEL`,
  `GOOGLE_BOOKS_API_KEY`, `CATALOG_CONTACT_EMAIL`, `FIREBASE_PROJECT_ID`
  (+ facultatives `OPENAI_PRICE_INPUT_PER_MTOK`, `OPENAI_PRICE_OUTPUT_PER_MTOK`)
  dans `/opt/apps/kodeks/.env`, hors Git. Les variables `VITE_FIREBASE_*` sont
  publiques par nature mais nécessaires au build.
- **CSP** : retirer `va.vercel-scripts.com` et `*.vercel-insights.com` si
  Vercel Analytics n'est plus utilisé.
- **Clé OpenAI expirée** (journal du 01/12) : à remplacer quel que soit le
  scénario.
- **Sauvegarde Firestore** : aujourd'hui les données des utilisateurs n'ont
  aucune copie indépendante. Même sans migrer, un export périodique (script
  local avec la clé admin, vers I: et C:) comblerait ce trou. C'est le gain le
  plus utile à court terme.

## 5. Recommandation

1. **Faire A**, en gardant Vercel en parallèle 2 à 4 semaines. Gain réel :
   limiteur d'usage efficace, plus de contrainte « non commercial » de Vercel
   Hobby, domaine GregDev propre, tout l'hébergement au même endroit. Risque
   faible, retour arrière par simple changement d'adresse.
2. **Ajouter tout de suite une sauvegarde des données Firestore** (export
   nocturne ou quotidien rapatrié sur I: et C:), indépendante du scénario.
3. **Ne pas faire B maintenant.** Le reconsidérer seulement si l'un de ces
   déclencheurs apparaît : quotas Spark approchés (console Firebase > Usage),
   besoin de requêtes ou statistiques SQL entre utilisateurs, ouverture
   commerciale à beaucoup d'utilisateurs, ou volonté de sortir de Google pour
   les données. Dans ce cas, le faire après la refonte visuelle, et idéalement
   avec un serveur plus proche de l'Europe.

## 6. Plan pas à pas pour A (une étape à la fois)

| # | Étape | Qui |
|---|---|---|
| 0 | Valider le scénario A et l'adresse `kodeks.gregdev.tech` | Utilisateur |
| 1 | Coder en local : adaptateur Node des deux fonctions, `Dockerfile`, `compose.yaml`, en-têtes, IP client via Caddy ; tests (`npm test`, typecheck, lint) et essai du conteneur sur le PC | Agent |
| 2 | Créer l'enregistrement A `kodeks` → IP du VPS chez Hostinger | Utilisateur (l'agent guide puis vérifie la résolution DNS) |
| 3 | Ajouter `kodeks.gregdev.tech` aux domaines autorisés de Firebase Auth | Utilisateur (console Firebase), l'agent guide |
| 4 | Déposer les valeurs des variables serveur dans `/opt/apps/kodeks/.env` sur le VPS | Utilisateur (ou l'agent copie le fichier `.env` local par SSH sur accord explicite ; aucune valeur dans le chat) |
| 5 | Déployer le conteneur, ajouter le bloc Caddy, recharger Caddy | Agent, **après accord** (le rechargement de Caddy touche les autres sites) |
| 6 | Tester : connexion e-mail et Google, ajout/suppression de livre, recherche catalogue, photo d'étagère (admin), installation PWA et hors ligne, en vue mobile puis sur un vrai téléphone | Agent (navigateur) puis Utilisateur (téléphone) |
| 7 | Sonde Uptime Kuma sur `https://kodeks.gregdev.tech` | Agent |
| 8 | Script de déploiement (`deploy-vps.ps1`) + dépôt privé `vps:/opt/depots/kodeks.git` ajouté à la sauvegarde ; documenter dans `REPRISE.md` | Agent |
| 9 | Après 2 à 4 semaines sans souci : décider de couper Vercel (ou d'y laisser une redirection) | Utilisateur |

En parallèle (indépendant) : script d'export des données Firestore vers I: et
C: (agent), lancé par une tâche planifiée Windows (accord utilisateur).

**Retour arrière** à toute étape : l'ancienne adresse Vercel reste en service ;
arrêter le conteneur (`docker compose down` dans `/opt/apps/kodeks`) et retirer
le bloc Caddy. Aucune donnée n'est déplacée en A.

## 7. Orientation donnée par l'utilisateur (01/12/2026, pas encore une décision)

- **Cible voulue : Firebase seulement pour la connexion** (Firebase Auth) ;
  toutes les données sur un serveur à nous (base de données sur le VPS).
  C'est le scénario B.
- **Choix du serveur en suspens** : peut-être un autre VPS que celui de
  Singapour. Un VPS en Europe (OVH a des centres en France) supprimerait le
  principal inconvénient de B, la latence.
- Méthode : construire à côté, Vercel et Firestore restent en service pendant
  tout le chantier ; bascule seulement à la fin, avec reprise de toutes les
  données, comme pour le passage des apps Projet 420 sur le VPS.
- Rappel : Kodeks est un projet **GregDev**, sans aucun lien avec Projet 420
  (dossier, base, conteneur et domaine séparés).
- Prochaine étape : réfléchir à l'architecture cible en détail (à reprendre
  avec l'utilisateur).

## 8. Question de décision

Quel chemin retenir ?

- **A + export Firestore** (recommandé) ;
- A seul ;
- B directement (gros chantier, après la refonte visuelle) ;
- rester sur Vercel et ne faire que l'export des données Firestore.
