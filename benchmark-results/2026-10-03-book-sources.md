# Benchmark des sources bibliographiques de Kodeks

Date : 2026-10-03T23:40:53.347Z

Corpus public : 100 éditions françaises récentes issues du catalogue BnF, réparties en cinq catégories de 20. Ce choix mesure bien les lacunes des sources actuelles sur les éditions françaises, mais favorise mécaniquement la présence des métadonnées BnF. Les couvertures BnF, elles, sont testées séparément et ne sont pas garanties par la présence d'une notice.

## Résultats globaux

| Source | Notice trouvée | ISBN exact | Titre cohérent | Couverture | Latence p50 | Latence p95 |
|---|---:|---:|---:|---:|---:|---:|
| Google Books | Indisponible (HTTP 429) | — | — | — | 3360 ms | 3969 ms |
| Open Library | 6/100 (6 %) | 6/100 | 2/100 | 1/100 (1 %) | 214 ms | 294 ms |
| BnF | 100/100 (100 %) | 100/100 | 100/100 (corpus) | 65/100 (65 %) | 220 ms | 990 ms |

## Résultats par catégorie

| Catégorie | Google notice / couverture | Open Library notice / couverture | BnF couverture | Couverture combinée |
|---|---:|---:|---:|---:|
| Mangas | 0/20 / 0/20 | 0/20 / 0/20 | 20/20 | 20/20 |
| BD et romans graphiques | 0/20 / 0/20 | 0/20 / 0/20 | 7/20 | 7/20 |
| Romans | 0/20 / 0/20 | 2/20 / 0/20 | 12/20 | 12/20 |
| Jeunesse hors BD | 0/20 / 0/20 | 1/20 / 0/20 | 17/20 | 17/20 |
| Documentaires et essais | 0/20 / 0/20 | 3/20 / 1/20 | 9/20 | 10/20 |

## Lecture

- Le comportement ISBN actuel (Google, puis Open Library seulement si Google ne trouve aucune notice) trouve 6/100 notices et 1/100 couvertures dans ce corpus.
- Google Books n'a pas pu être évalué : les 100 requêtes ont reçu HTTP 429, avec un quota quotidien nul dans l'environnement testé. Aucune clé `VITE_GOOGLE_BOOKS_API_KEY` n'est actuellement configurée dans `.env`.
- L'agrégation des trois sources porte la disponibilité d'une couverture à 66/100.
- 0/100 éditions ont une notice Google sans couverture alors qu'une autre source fournit une couverture : le fallback uniquement en cas d'absence de notice perd donc des images utiles.
- 4/100 résultats Google ou Open Library ont un titre insuffisamment proche de la notice de référence et doivent rester soumis au classement ou à la vérification humaine.

Les résultats détaillés et les erreurs réseau figurent dans le fichier JSON associé.
