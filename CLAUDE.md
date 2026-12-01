# Instructions pour Claude Code

## Règles Obligatoires à Suivre

### Journal de Développement
- **OBLIGATOIRE** : Toujours mettre à jour `JOURNAL.md` après chaque modification
- **Objectif** : Permettre à un autre Claude Code de reprendre le projet facilement
- **Format** : Documenter le problème, la solution, les fichiers modifiés, et prochaines étapes

### Structure du Projet
- **Type** : Application React + TypeScript + Vite + PWA
- **Base de données** : Firebase Firestore
- **Authentification** : Firebase Auth
- **Stockage** : aucun (forfait Spark ; couvertures compressées dans Firestore)
- **Serveur** : fonctions Vercel `api/catalog/search.ts` et `api/admin/shelf-scan.ts`
- **Styling** : TailwindCSS

### Reprise et priorités
- **Reprise** : `REPRISE.md` (adresses, commandes, variables, déploiement)
- **Priorités** : dernier audit `docs/AUDIT_2026-12-01.md`, section « Ordre conseillé »
- Projet GregDev rattaché au Cerveau (`I:\MrPoyDocs\ProjetsDevPerso\Cerveau`) :
  ajouter aussi une ligne dans `Cerveau/journal.md` après chaque intervention

### Commandes Importantes
- Build : `npm run build`
- Dev : `npm run dev` (DEMANDER AVANT de lancer !)
- Lint : `npm run lint`
- Type check : `npm run typecheck`

### Fichiers Critiques
- `src/firebase.ts` : Configuration Firebase + fonctions utilitaires
- `vite.config.ts` : Configuration PWA + build
- `firestore.rules` : Règles de sécurité Firestore (déployer dans console)
- `JOURNAL.md` : Journal de développement (TOUJOURS mettre à jour)

### ⚠️ Contraintes
- **COMMITS** :
  - JAMAIS commiter sans demande explicite
  - Commiter AVANT chaque grand changement pour sauvegarder l'état stable
  - JAMAIS mentionner "Claude Code" dans les messages de commit ou l'historique git
  - Utiliser des messages de commit professionnels et descriptifs
- **DÉVELOPPEMENT** :
  - TOUJOURS documenter dans JOURNAL.md après chaque modification
  - DEMANDER avant de lancer le serveur dev (`npm run dev`)
  - Pratiquer le clean code (code propre, lisible, maintenable)
  - Vérifier lint/typecheck après modifications importantes