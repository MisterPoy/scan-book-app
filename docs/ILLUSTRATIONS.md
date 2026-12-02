# Illustrations de Kodeks

Bibliothèque d'illustrations du projet, créée le 02/12/2026. Code : `src/illustrations/`. Atelier (développement) : `/atelier/illustrations`.

## Deux familles, à ne jamais mélanger

| Famille | Fichier | Rôle | Affichage |
|---|---|---|---|
| **Scènes** | `scenes.tsx` | Une par page vide : collection vide, envies vides, aucune série, aucun résultat, hors ligne, erreur, bienvenue | Petite taille (≈ 220 px de large), couleurs pleines, au-dessus du texte de la page vide |
| **Motifs de fond** | `motifs.tsx` | Un par page de l'app, en décor de fond | Grand, très estompé (`--il-motif-alpha`, environ 8 %), derrière le contenu, jamais derrière le texte sur ordinateur |

Une scène n'est jamais réutilisée comme motif de fond, et inversement. Un même dessin n'apparaît pas deux fois dans l'app.

Le catalogue (`catalog.ts`) liste chaque élément avec son usage prévu. Maquettes de référence : `docs/maquettes/phase8-illustrations.html` (scènes) et `docs/maquettes/phase9-fonds.html` (motifs et répartition par page).

## Où chaque dessin est utilisé (intégration du 02/12/2026)

### Scènes des pages vides

| Scène | Écran | Fichier |
|---|---|---|
| `SceneEmptyCollection` | Collection vide | `features/collection/CollectionPage.tsx` |
| `SceneNoSeries` | Vue Séries sans série | `features/collection/CollectionPage.tsx` |
| `SceneEmptyWishlist` | Liste d'envies vide | `features/wishlist/WishlistPage.tsx` |
| `SceneNoResults` | Aucun résultat de recherche | `features/search/SearchResults.tsx` |
| `SceneOffline` | Fiche indisponible, hors ligne | `App.tsx` |
| `SceneError` | Écran d'erreur | `components/ErrorBoundary.tsx` |
| `SceneWelcome` | Bienvenue (connecté, collection vide) | `features/home/HomeIntro.tsx` |

Les pages vides passent la scène à `EmptyState` par sa propriété `illustration`.

### Motifs de fond

| Motif | Page | Où il est posé |
|---|---|---|
| fauteuil (`armchair`) | Accueil | `App.tsx` → `PageBackdrop`, à gauche |
| échelle (`ladder`) | Collection (grille, liste) | `CollectionPage.tsx` → `PageBackdrop` |
| tour de livres (`tower`) | Collection, vue Séries | `CollectionPage.tsx` → `PageBackdrop` |
| sac en toile (`tote`) | Liste d'envies | `App.tsx` → `PageBackdrop`, à gauche |
| boîte de bouquiniste (`stall`) | Résultats de recherche | `App.tsx` → `PageBackdrop`, à gauche |
| livre retourné (`tent`) | Fiche d'un livre (catalogue ou collection) | `App.tsx` → `PageBackdrop`, plus discret |
| machine à écrire (`typewriter`) | Fenêtre de connexion | `AuthDialog.tsx` → `Dialog motif` |
| fenêtre (`window`) | Fenêtre Réglages | `SettingsDialog.tsx` → `Dialog motif` |
| chariot (`cart`) | Fenêtre Bibliothèques | `LibrariesDialog.tsx` → `Dialog motif` |

`PageBackdrop` (`src/illustrations/PageBackdrop.tsx`) : téléphone d'abord, le motif se pose en bas au-dessus de la barre d'onglets ; sur grand écran, il se range dans la marge libre (calculée d'après la largeur du contenu, `contentRem`) et disparaît si elle est trop étroite. Le parent doit avoir la classe `isolate` (c'est le cas de la racine d'`App`). Dans une fenêtre, la propriété `motif` de `Dialog` place le motif dans le coin bas du panneau.

## Le style : aplats découpés

- Formes pleines, sans contour, coins légèrement arrondis.
- Palette des couvertures et de l'étagère (`palette.ts`, valeurs claires et sombres dans `design-tokens.css`) : `dark`, `cream`, `sand`, `green`, `navy`, `ochre`, `wine`, `board`.
- Petite ombre « papier découpé » sous les formes des scènes (classe `k-il-cut`). Les motifs de fond n'en ont pas, puisqu'ils sont estompés.
- Un peu de nature morte (plante, tasse, lampe, fauteuil…), toujours autour du livre.

## Ce qui est interdit (retours de l'utilisateur)

- **Pas de signet.** Trois essais ont été jugés faux : ruban qui déborde, qui se dresse, qui sort de nulle part. Si un jour on en remet un, il doit être physiquement juste : ruban fixé en haut du dos, qui court entre les pages et ressort par le bas. Sinon, rien.
- **Pas de petits traits rayonnants, d'éclats ni de « guillemets » graphiques** autour des sujets.
- **Pas de trait fin et maigre** : le style est l'aplat.
- **Pas de motif répété en mosaïque** dans le fond : on voit les carreaux.
- **Objets cohérents** : un livre posé l'est à plat, sans flotter ; une pile tient debout ; rien ne passe à travers un autre objet.
- Le rouge vif `#c2331a` reste réservé au logo et à l'identité : pas de rouge dans les illustrations.

## Utilisation

```tsx
import { Illustration, SceneEmptyCollection } from "../illustrations/scenes";
import { BackgroundMotif, MotifLadder } from "../illustrations/motifs";

// Page vide (décorative : le texte de la page dit déjà tout)
<Illustration><SceneEmptyCollection /></Illustration>

// Fond d'une page (positionné par la page, derrière le contenu)
<BackgroundMotif className="absolute bottom-0 right-0 w-[300px]"><MotifLadder /></BackgroundMotif>
```

`Illustration` et `BackgroundMotif` sont décoratifs (`aria-hidden`). Pour une scène qui porte un sens, passer `label` à `Illustration`.

## Ajouter un dessin

1. Le dessiner dans le repère commun (scène : `0 26 240 124`, sol à y = 128 ; motif : `0 0 240 160`, sol vers y = 150), avec les formes de `parts.tsx` quand elles conviennent.
2. Vérifier en clair et en sombre dans `/atelier/illustrations`, en couleurs pleines puis estompé.
3. L'ajouter au catalogue (`catalog.ts`) avec son usage, sans doublon avec un dessin existant.
4. Noter l'ajout dans `JOURNAL.md`.
