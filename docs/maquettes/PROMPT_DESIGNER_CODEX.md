# Prompt pour Codex — mission de designer graphique (Kodeks)

Rédigé le 02/12/2026. À coller tel quel dans une conversation Codex ouverte sur le dossier du projet.

---

Tu interviens comme **designer graphique et directeur artistique** sur Kodeks, une application web (PWA) de bibliothèque personnelle. Ta mission : **réinventer les maquettes d'habillage et d'illustration**. Tu ne codes pas l'application : tu produis de la réflexion et des maquettes HTML autonomes.

## Le projet

- Dossier : `I:\MrPoyDocs\ProjetsDevPerso\bibliothèque\scan-book-app`
- En ligne : https://scan-book-app.vercel.app
- Usage : on scanne le code-barres d'un livre ou on le cherche par son titre, il rejoint sa collection. Ensuite on le range dans des bibliothèques (salon, mangas, BD…), on suit ses lectures (à lire, en cours, lu), on voit ses séries et les tomes manquants, on tient une liste d'envies et on exporte la collection.
- Public : lecteurs et collectionneurs (romans, mangas, BD), surtout sur téléphone.
- Ton : sobre, professionnel, chaleureux, jamais criard.

## L'identité déjà validée (à respecter)

- **Logo** : trois livres sur une étagère dans un carré arrondi, avec un signet rouge en haut à droite. Fichiers : `public/logo.svg` et `public/icons/icon-512x512.png`.
- **Couleurs** : papier et encre. Fond `#f3f0e8` (clair) ou `#0f0f0e` (sombre), encre `#121110` ou `#eeeae2`. L'encre sert aux actions ; le **rouge `#c2331a` est réservé à l'identité**, et les erreurs ont leur propre rouge, toujours avec une icône. Tous les jetons sont dans `src/styles/design-tokens.css`.
- **Polices** : Gloock pour les titres, Literata pour le texte, Albert Sans pour l'interface.
- **Clair et sombre** : tout doit fonctionner dans les deux modes.
- **Mobile d'abord.**

## Ce qui existe déjà (à regarder avant toute chose)

- `docs/maquettes/phase0-identite.html` : la charte validée (couleurs, polices, logo, composants).
- `docs/maquettes/phase7-habillage.html` : l'habillage validé et en ligne, à savoir le grain de papier, l'**étagère de dos de livres** sous les titres (composant `src/components/brand/BookShelf.tsx`) et l'accueil connecté.
- `docs/maquettes/phase8-illustrations.html` (source `phase8-illustrations.src.html`) : ma proposition d'illustrations des écrans vides en **aplats découpés**. Le principe plaît, le rendu pas encore.
- L'app elle-même : lance `npm run build`, puis sers le dossier `dist` ou regarde le site en ligne.

## Ce que l'utilisateur a dit (retours à prendre au sérieux)

1. L'app est propre et professionnelle mais **« un peu pauvre »** : fond uni, peu d'éléments graphiques à part le logo, du texte et des traits. Il veut **un peu plus graphique, sans que ça éclate aux yeux**.
2. Direction retenue pour les illustrations : **aplats découpés** (formes pleines, sans contour, palette des couvertures et de l'étagère, petite ombre de papier découpé), avec un peu de **nature morte** (plante, tasse, lampe), **centrés sur le livre**.
3. Il **n'aime pas** :
   - les petits traits rayonnants, les éclats ou les « guillemets » graphiques autour des sujets (esthétique « IA ») ;
   - les dessins au trait fin et maigre (première tentative refusée) ;
   - les illustrations trop grosses, et les images lourdes ou longues à charger.
4. **Les signets** : trois tentatives ratées (ruban qui déborde, qui se dresse en l'air comme s'il s'envolait, qui sort de nulle part). Aujourd'hui ils sont retirés. Si tu en remets un, il doit être **physiquement juste** : un signet est un ruban fixé en haut du dos, qui court entre les pages et ressort par le bas du livre. Sinon, n'en mets pas.
5. **Le fond** : une texture répétée en mosaïque laissait voir ses carreaux, et il a trouvé ça « horrible et pas pro ». Aucun motif répété visible n'est acceptable.
6. **Idée à explorer pour le fond** : de **grandes formes en aplats découpés, très estompées**, dans le style des illustrations (livres, étagère, objets de lecture), en arrière-plan de certaines pages. À toi de juger si c'est une bonne idée, et où et comment.

## Ta mission

**Étape 1 — Réfléchir, par écrit, avant de dessiner.** Rédige `docs/maquettes/designer-reflexion.md` :
- ce que tu comprends de l'esprit de Kodeks ;
- deux ou trois **directions artistiques** pour les illustrations, avec pour chacune son principe, ses forces, ses risques et des exemples de références (styles, pas de marques à copier) ;
- ton avis sur l'**habillage du fond**, dont l'idée des grandes formes estompées : où les mettre (accueil, collection, écrans vides, connexion…), à quelle intensité, en clair et en sombre ;
- ta recommandation argumentée.

**Étape 2 — Maquette.** Crée `docs/maquettes/phase9-designer.src.html`, puis assemble-la avec `node docs/maquettes/build.mjs phase9-designer` (ce script intègre les polices de `docs/maquettes/assets/fonts` : réutilise les balises `@@FONT:gloock@@` comme dans les autres maquettes). Elle doit contenir :
- les **sept scènes** des écrans vides, réinventées : collection vide, liste d'envies vide, aucune série, aucun résultat de recherche, hors ligne, erreur, bienvenue ;
- deux ou trois écrans de téléphone (accueil, collection, un écran vide) avec ta proposition de **fond** ;
- un bouton **Clair / Sombre** ;
- si tu hésites entre deux directions, montre-les côte à côte.

## Contraintes techniques

- Illustrations en **SVG dessiné à la main**, légères (quelques Ko chacune), nettes à toutes les tailles, couleurs adaptées au mode sombre par des variables CSS. Pas d'images générées ni lourdes.
- Fond : aucun motif dont la répétition se voit. Préfère des dégradés, de grandes formes uniques ou un grain très fin sans jointure.
- Accessible : les illustrations sont décoratives (`aria-hidden`) ou ont un texte alternatif court ; le texte reste lisible par-dessus.
- Respecte les règles du Cerveau : `I:\MrPoyDocs\ProjetsDevPerso\Cerveau\regles.md`, en particulier la section « Préférence visuelle ».

## Ce que tu ne fais pas

- Tu ne modifies **aucun fichier de l'application** (`src/`, `public/`, `index.html`, `vite.config.ts`…) : uniquement `docs/maquettes/`.
- Tu ne fais **aucun commit** et ne publies rien.
- Tu écris tout en **français**.

## À la fin

Ajoute une entrée dans `JOURNAL.md` (date, mission, fichiers créés), puis une ligne dans `I:\MrPoyDocs\ProjetsDevPerso\Cerveau\journal.md`. Termine par un court résumé : ta direction recommandée, les fichiers à ouvrir, et les questions que tu poses à l'utilisateur.
