# Reprise — Kodeks

Fiche courte pour reprendre le projet sans le chat. Détail des interventions :
`JOURNAL.md` (entrées les plus récentes en haut). Dernier audit :
`docs/AUDIT_2026-12-01.md`.

## Identité et état

- Projet GregDev (jamais associé à Mr Poyou), rattaché au Cerveau
  (`Cerveau/projets.md`).
- Repris par Claude le 01/12/2026.
- PWA React 19 + TypeScript + Vite 7 + Tailwind 4 ; Firebase Auth et
  Firestore (forfait gratuit Spark, sans Storage ni Cloud Functions) ;
  deux fonctions Vercel : `/api/catalog/search` et `/api/admin/shelf-scan`.

## Adresses

- Production : https://scan-book-app.vercel.app
- Code : https://github.com/MisterPoy/scan-book-app (branche `main`)
- Firebase : projet `scanbook-27440`

## Commandes (PowerShell, depuis ce dossier)

```
npm ci
npm run lint
npm run typecheck
npm test                # Vitest
npm run test:rules      # règles Firestore, Java 21 requis
npm run build
npm run dev             # demander à l'utilisateur avant de lancer
node docs/maquettes/build.mjs phase0-identite   # assembler une maquette autonome
node docs/maquettes/serve.mjs                    # voir les maquettes : http://localhost:4319
npm run test:e2e        # tests de parcours Playwright (après npm run build)
npm run generate-icons  # régénère favicon et icônes PWA depuis le logo (Chromium de Playwright requis)
# Aperçu local avec l'atelier des composants (/atelier), sans serveur de dev :
$env:NODE_ENV="development"; npx vite build --mode development --outDir dist-atelier
node docs/maquettes/serve.mjs dist-atelier 4320   # http://localhost:4320/atelier
```

Refonte en cours sur la branche `refonte-2026-12` (non publiée) ; `main` reste
la production. Plan : `docs/PLAN_REFONTE_2026-12.md` ; fonctions à ne pas
perdre : `docs/INVENTAIRE_FONCTIONS_2026-12.md`.

Node attendu : 22 (`engines`). La machine est en Node 26 : les tests passent
grâce au stockage mémoire de `src/test/setup.ts`.

Git : le dossier appartient à un ancien compte Windows ; pour lire l'état sans
modifier la configuration globale :
`git -c safe.directory=* status`.

`npm run dev` ne sert pas les fonctions `api/` : pour les tester en local,
soit `vercel dev` (connexion Vercel requise), soit regrouper la fonction avec
esbuild et l'appeler depuis Node (méthode utilisée le 01/12/2026, voir le
journal).

## Déploiement

- Frontend et fonctions : Vercel (à confirmer : déploiement automatique à
  chaque push sur `main`).
- Règles et index Firestore :
  `npx firebase deploy --project scanbook-27440 --only firestore:rules,firestore:indexes`
  (voir `docs/ACTIONS_FIREBASE_CONSOLE.md`).
- Administrateur : claim `admin: true` posé avec l'outil local `admin-tools/`
  (`docs/firebase-admin-setup.md`).

## Variables (noms seulement, jamais les valeurs ici)

Navigateur (préfixe `VITE_`, aussi dans Vercel) : `VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
`VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.

Serveur uniquement (Vercel) : `FIREBASE_PROJECT_ID`, `OPENAI_API_KEY`,
`OPENAI_VISION_MODEL`, `GOOGLE_BOOKS_API_KEY`, `CATALOG_CONTACT_EMAIL`.
Facultatives : `OPENAI_PRICE_INPUT_PER_MTOK` et `OPENAI_PRICE_OUTPUT_PER_MTOK`
(tarif du modèle en dollars par million de jetons, d'après la page de prix
OpenAI) ; sans elles, la photo d'étagère affiche les jetons au lieu du coût.
Journal des analyses d'étagère : collection Firestore `shelfScanLogs` (admin
seulement), consultable et exportable depuis l'import d'étagère.

Le `.env` local contient encore des variables obsolètes
(`VITE_FIREBASE_VAPID_KEY`, `VITE_ADMIN_UID`, `VITE_FIREBASE_STORAGE_BUCKET`).

## Fichiers sensibles

- `.env` et `serviceAccountKey.json` (clé admin Firebase) : ignorés par Git,
  présents seulement sur ce disque. À garder aussi dans un coffre
  (gestionnaire de mots de passe) ou à révoquer s'ils ne servent plus.

## Sauvegarde

- Copie indépendante : le dépôt GitHub, pour ce qui est commité et poussé.
- Au 01/12/2026, le chantier « moteur de catalogue » et la limite d'usage ne
  sont ni commités ni poussés : ils n'existent que sur ce disque.
- Archive ancienne : `../scan-book-app.zip` (29/11/2025).
