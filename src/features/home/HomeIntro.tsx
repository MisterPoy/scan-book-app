import { useState } from "react";
import BookCover from "../../components/BookCover";
import BookShelf from "../../components/brand/BookShelf";
import { Illustration, SceneWelcome } from "../../illustrations/scenes";
import Button from "../../components/ui/Button";
import { Kicker } from "../../components/ui/Display";
import { ScanIcon } from "../../components/ui/icons";

/** Livre affiché sur l'accueil (lecture en cours, derniers ajouts). */
export interface HomeBook {
  isbn: string;
  title: string;
  authors?: string[];
  customCoverUrl?: string;
}

const WELCOME_KEY = "kodeks-bienvenue-vue";

const WELCOME_STEPS = [
  { title: "Ajoutez", text: "Scannez le code-barres au dos d'un livre, ou cherchez-le par son titre." },
  { title: "Rangez", text: "Créez des bibliothèques (salon, mangas, à prêter…) et classez vos livres." },
  { title: "Suivez", text: "À lire, en cours, lu : votre collection se trie et se filtre en un geste." },
];

const EXAMPLES = ["Le Petit Prince", "One Piece", "Dune"];

const STEPS = [
  { title: "Trouver", text: "Les catalogues de la BnF, de Google Books et d'Open Library." },
  { title: "Ranger", text: "Vos bibliothèques, vos statuts de lecture, vos séries." },
  { title: "Retrouver", text: "Votre collection triée, filtrée et exportable." },
];

interface HomeIntroProps {
  signedIn: boolean;
  displayName?: string | null;
  disabled: boolean;
  onScan: () => void;
  onManualAdd: () => void;
  onExample: (query: string) => void;
  /** La barre de recherche, placée sous le titre. */
  search: React.ReactNode;
  collectionCount: number;
  onOpenCollection: () => void;
  /** Livres « en cours », du plus récent au plus ancien. */
  readingNow?: HomeBook[];
  /** Derniers livres ajoutés à la collection. */
  recentlyAdded?: HomeBook[];
  onOpenBook?: (isbn: string) => void;
  /** Prêts en cours : nombre, et ceux dont le rappel est passé. */
  loans?: { total: number; due: Array<{ isbn: string; title: string; to: string; days: number }> };
  onOpenLoans?: () => void;
}

const greeting = () => (new Date().getHours() >= 18 ? "Bonsoir" : "Bonjour");

/** Accueil : ce que fait Kodeks, la recherche et les deux façons d'ajouter. */
export default function HomeIntro({
  signedIn,
  displayName,
  disabled,
  onScan,
  onManualAdd,
  onExample,
  search,
  collectionCount,
  onOpenCollection,
  readingNow = [],
  recentlyAdded = [],
  onOpenBook,
  loans,
  onOpenLoans,
}: HomeIntroProps) {
  const hasBooks = signedIn && collectionCount > 0;
  const [welcomeSeen, setWelcomeSeen] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) === "1";
    } catch {
      return false;
    }
  });
  const dismissWelcome = () => {
    setWelcomeSeen(true);
    try {
      localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // Sans stockage, le mot de bienvenue reviendra : sans gravité.
    }
  };

  return (
    <section className="mx-auto max-w-2xl pt-6 sm:pt-12" aria-labelledby="titre-accueil">
      <Kicker>{signedIn ? `${greeting()}${displayName ? `, ${displayName}` : ""}` : "Bibliothèque personnelle · gratuite"}</Kicker>
      <h1 id="titre-accueil" className="mt-3 font-display text-[2.45rem] leading-[1.02] tracking-[-0.02em] text-ink sm:text-[3.4rem]">
        {hasBooks ? "Votre bibliothèque" : signedIn ? "Quel livre ajoutez-vous ?" : "Tous vos livres, au même endroit."}
      </h1>
      {signedIn && <BookShelf className="mt-4" />}
      {!signedIn && (
        <p className="mt-3 max-w-xl font-text text-[16px] leading-relaxed text-ink-2">
          Scannez un code-barres ou cherchez un titre : Kodeks retrouve la fiche, la couverture et la série. Sans
          publicité, vos données restent à vous.
        </p>
      )}

      <div className="mt-6">{search}</div>

      <div className={`mt-3 flex-wrap items-center gap-1.5 font-ui text-xs text-ink-3 ${hasBooks ? "hidden" : "flex"}`}>
        <span className="mr-0.5">Essayez :</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={disabled}
            onClick={() => onExample(example)}
            className="k-ui min-h-9 rounded-full border border-rule px-3 font-ui text-[13px] font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink disabled:opacity-40"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="mt-7 grid gap-1 sm:flex sm:items-center sm:gap-4">
        <Button icon={<ScanIcon />} onClick={onScan} disabled={disabled} className="sm:px-7" block>
          Scanner un livre
        </Button>
        <Button variant="link" onClick={onManualAdd} disabled={disabled} className="justify-self-center whitespace-nowrap">
          ou ajouter un livre à la main
        </Button>
      </div>

      {hasBooks && readingNow.length > 0 && (
        <section className="mt-10" aria-labelledby="titre-en-cours">
          <h2 id="titre-en-cours" className="font-ui text-[15px] font-semibold text-ink">
            En cours de lecture
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {readingNow.slice(0, 2).map((book) => (
              <li key={book.isbn}>
                <button
                  type="button"
                  onClick={() => onOpenBook?.(book.isbn)}
                  className="k-ui grid w-full grid-cols-[72px_1fr] items-center gap-3.5 rounded-[14px] border border-rule bg-surface p-3 text-left shadow-raised transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <BookCover
                    title={book.title}
                    authors={book.authors}
                    isbn={book.isbn}
                    customCoverUrl={book.customCoverUrl}
                    className="w-[72px] rounded-[2px_4px_4px_2px] shadow-cover"
                  />
                  <span className="min-w-0">
                    <Kicker>En cours</Kicker>
                    <span className="mt-1.5 block font-display text-[21px] leading-[1.08] text-ink">{book.title}</span>
                    <span className="mt-1 block truncate font-text text-[14px] text-ink-2">{book.authors?.join(", ")}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasBooks && loans && loans.total > 0 && (
        <section className="mt-9" aria-labelledby="titre-prets">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="titre-prets" className="font-ui text-[15px] font-semibold text-ink">
              Prêts
            </h2>
            <Button variant="link" size="sm" onClick={onOpenLoans}>
              Mes prêts ({loans.total})
            </Button>
          </div>
          {loans.due.length > 0 ? (
            <ul className="mt-3 grid gap-2">
              {loans.due.slice(0, 3).map((loan) => (
                <li key={loan.isbn}>
                  <button
                    type="button"
                    onClick={() => onOpenBook?.(loan.isbn)}
                    className="k-ui grid w-full grid-cols-[auto_1fr] items-center gap-3 rounded-[12px] border border-accent/50 bg-surface px-4 py-3 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <svg viewBox="0 0 24 24" className="size-5 text-accent-ink" aria-hidden="true">
                      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
                      <path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                    </svg>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-[17px] leading-tight text-ink">{loan.title}</span>
                      <span className="font-ui text-[13px] text-accent-ink">
                        Prêté à {loan.to} depuis {loan.days} jours : pensez à le récupérer.
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 font-text text-[14.5px] text-ink-2">
              {loans.total} livre{loans.total > 1 ? "s" : ""} prêté{loans.total > 1 ? "s" : ""}, aucun rappel en attente.
            </p>
          )}
        </section>
      )}

      {hasBooks && recentlyAdded.length > 0 && (
        <section className="mt-9" aria-labelledby="titre-derniers-ajouts">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="titre-derniers-ajouts" className="font-ui text-[15px] font-semibold text-ink">
              Derniers ajouts
            </h2>
            <Button variant="link" size="sm" onClick={onOpenCollection}>
              Toute la collection ({collectionCount})
            </Button>
          </div>
          <ul className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3 [scrollbar-width:thin]">
            {recentlyAdded.slice(0, 10).map((book) => (
              <li key={book.isbn} className="w-[88px] shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => onOpenBook?.(book.isbn)}
                  className="k-ui group grid w-full gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
                >
                  <BookCover
                    title={book.title}
                    authors={book.authors}
                    isbn={book.isbn}
                    customCoverUrl={book.customCoverUrl}
                    hoverZoom
                    className="w-full rounded-[2px_4px_4px_2px] shadow-cover"
                  />
                  <span className="line-clamp-2 font-ui text-[12px] font-semibold leading-tight text-ink">{book.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {signedIn && collectionCount === 0 && !welcomeSeen && (
        <section className="mt-10 rounded-[14px] border border-rule bg-surface p-5" aria-labelledby="titre-bienvenue">
          <div className="mb-3 flex justify-center">
            <Illustration>
              <SceneWelcome />
            </Illustration>
          </div>
          <Kicker>Bienvenue</Kicker>
          <h2 id="titre-bienvenue" className="mt-2 font-display text-[1.7rem] leading-tight text-ink">
            Votre bibliothèque est prête.
          </h2>
          <ol className="mt-4 border-t border-ink">
            {WELCOME_STEPS.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[34px_1fr] gap-x-2 border-b border-rule py-3">
                <span className="font-text text-[20px] italic leading-none text-accent">{String(index + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block font-display text-[18px] leading-tight text-ink">{step.title}</span>
                  <span className="mt-0.5 block font-text text-[14px] text-ink-2">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" icon={<ScanIcon />} onClick={onScan} disabled={disabled}>
              Scanner mon premier livre
            </Button>
            <Button variant="ghost" onClick={dismissWelcome}>
              Compris
            </Button>
          </div>
        </section>
      )}

      {!signedIn && (
        <ol className="mt-10 border-t border-ink sm:grid sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid grid-cols-[34px_1fr] gap-x-2 gap-y-1 border-b border-rule py-3.5 sm:block sm:border-b-0">
              <span className="font-text text-[22px] italic leading-none text-accent">{String(index + 1).padStart(2, "0")}</span>
              <span className="font-display text-[19px] leading-tight text-ink sm:mt-2 sm:block">{step.title}</span>
              <span className="col-start-2 font-text text-[14px] text-ink-2 sm:mt-1 sm:block">{step.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
