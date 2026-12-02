import { Illustration, SceneNoResults } from "../../illustrations/scenes";
import BookCover from "../../components/BookCover";
import Button from "../../components/ui/Button";
import { EmptyState, Notice, SeriesLabel } from "../../components/ui/Display";
import { CheckIcon, ChevronRightIcon, PlusIcon } from "../../components/ui/icons";
import type { SearchBook } from "../../types/searchBook";
import { yearOf } from "../../utils/searchQuery";

interface SearchResultsProps {
  query: string;
  results: SearchBook[];
  visibleCount: number;
  onShowMore: () => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (book: SearchBook) => void;
  ownedIsbns: Set<string>;
  /** Sélection multiple : seulement pour un compte connecté. */
  canSelect: boolean;
  selectionMode: boolean;
  onSelectionModeChange: (active: boolean) => void;
  selected: string[];
  onToggle: (isbn: string) => void;
  onSelectMany: (isbns: string[]) => void;
  onAddSelected: () => void;
  /** Liste d'envies : livres déjà notés, et ajout / retrait en un geste. */
  wishIsbns?: Set<string>;
  onToggleWish?: (book: SearchBook) => void;
}

const SOURCE_NAMES: Record<string, string> = { bnf: "BnF", google: "Google Books", openlibrary: "Open Library" };

function sourcesOf(results: SearchBook[]): string {
  const names = new Set<string>();
  for (const book of results) {
    for (const source of book.metadataSources ?? []) names.add(SOURCE_NAMES[source.toLowerCase()] ?? source);
  }
  return [...names].join(" · ");
}

function ResultSkeleton() {
  return (
    <div className="grid grid-cols-[52px_1fr] gap-3 border-b border-rule py-3" aria-hidden="true">
      <div className="aspect-[2/3] animate-pulse rounded-[3px] bg-rule" />
      <div className="grid content-center gap-2">
        <div className="h-3.5 w-3/4 animate-pulse rounded bg-rule" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-rule" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-rule" />
      </div>
    </div>
  );
}

export default function SearchResults({
  query,
  results,
  visibleCount,
  onShowMore,
  loading,
  error,
  onRetry,
  onOpen,
  ownedIsbns,
  canSelect,
  selectionMode,
  onSelectionModeChange,
  selected,
  onToggle,
  onSelectMany,
  onAddSelected,
  wishIsbns,
  onToggleWish,
}: SearchResultsProps) {
  const visible = results.slice(0, visibleCount);
  const selectable = visible.filter((book) => book.isbn && !ownedIsbns.has(book.isbn)).map((book) => book.isbn as string);

  return (
    <section id="search-results" aria-labelledby="titre-resultats" className="mt-6">
      <h2 id="titre-resultats" className="sr-only">
        Résultats pour « {query} »
      </h2>

      {loading ? (
        <div role="status" aria-label="Recherche en cours">
          <p className="mb-3 font-ui text-[13px] text-ink-3">Recherche dans les catalogues…</p>
          <div className="border-t border-ink">
            {Array.from({ length: 4 }, (_, index) => (
              <ResultSkeleton key={index} />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="grid gap-3 border-t border-ink pt-4">
          <Notice>{error}</Notice>
          <div>
            <Button variant="secondary" onClick={onRetry}>
              Réessayer
            </Button>
          </div>
        </div>
      ) : results.length === 0 ? (
        <div className="border-t border-ink">
          <EmptyState
            title={`Aucun résultat pour « ${query} »`}
            illustration={
              <Illustration>
                <SceneNoResults />
              </Illustration>
            }
          >
            Vérifiez l'orthographe, essayez le nom de l'auteur, ou scannez le code-barres du livre.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-ui text-[13px] text-ink-3">
            <span>
              {selectionMode
                ? `${selected.length} sélectionné${selected.length > 1 ? "s" : ""}`
                : `${results.length} résultat${results.length > 1 ? "s" : ""}`}
            </span>
            {selectionMode ? (
              <span className="flex gap-1">
                <Button variant="link" size="sm" className="!min-h-9 text-[13px]" onClick={() => onSelectMany(selectable)}>
                  Tout sélectionner
                </Button>
                <Button variant="link" size="sm" className="!min-h-9 text-[13px]" onClick={() => onSelectionModeChange(false)}>
                  Terminer
                </Button>
              </span>
            ) : canSelect ? (
              <Button variant="link" size="sm" className="!min-h-9 text-[13px]" onClick={() => onSelectionModeChange(true)}>
                Sélectionner plusieurs
              </Button>
            ) : (
              <span>{sourcesOf(results)}</span>
            )}
          </div>

          <ul className="border-t border-ink">
            {visible.map((book, index) => {
              const isbn = book.isbn ?? "";
              const owned = Boolean(isbn && ownedIsbns.has(isbn));
              const isSelected = selectionMode && selected.includes(isbn);
              const meta = [book.publisher, yearOf(book.publishedDate), book.pageCount ? `${book.pageCount} p.` : null]
                .filter(Boolean)
                .join(" · ");
              const content = (
                <>
                  <BookCover
                    title={book.title}
                    authors={book.authors}
                    isbn={book.isbn}
                    customCoverUrl={book.customCoverUrl ?? book.imageLinks?.thumbnail}
                    className="w-[52px] rounded-[2px_4px_4px_2px] shadow-cover"
                  />
                  <span className="min-w-0">
                    <span className="block font-display text-[17px] leading-tight text-ink">{book.title}</span>
                    {book.authors?.length ? (
                      <span className="mt-0.5 block truncate font-text text-[13.5px] text-ink-2">{book.authors.join(", ")}</span>
                    ) : null}
                    {meta && <span className="mt-1 block font-ui text-xs text-ink-3">{meta}</span>}
                    {(book.series || book.volume || owned) && (
                      <span className="mt-1.5 flex flex-wrap items-center gap-2">
                        <SeriesLabel series={book.series} volume={book.volume} />
                        {owned && (
                          <span className="inline-flex h-[24px] items-center gap-1 rounded-full border border-rule px-2 font-ui text-[11.5px] font-semibold text-ink-2">
                            <CheckIcon size={12} /> Dans votre collection
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                </>
              );

              if (selectionMode) {
                const disabled = !isbn || owned;
                return (
                  <li key={isbn || `${book.title}-${index}`} className="border-b border-rule">
                    <label
                      className={`grid min-h-[76px] cursor-pointer grid-cols-[52px_1fr_28px] items-center gap-3 px-1.5 py-3 transition-colors ${
                        isSelected ? "bg-select" : "hover:bg-select"
                      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                    >
                      {content}
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={isSelected}
                        disabled={disabled}
                        onChange={() => onToggle(isbn)}
                        aria-label={`Sélectionner ${book.title}`}
                      />
                      <span
                        aria-hidden="true"
                        className={`grid size-[22px] place-items-center rounded-[6px] border-[1.5px] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${
                          isSelected ? "border-ink bg-ink text-paper" : "border-ink-3"
                        }`}
                      >
                        {isSelected && <CheckIcon size={14} />}
                      </span>
                    </label>
                  </li>
                );
              }

              return (
                <li key={isbn || `${book.title}-${index}`} className="flex items-center border-b border-rule">
                  <button
                    type="button"
                    onClick={() => onOpen(book)}
                    className="k-ui grid min-w-0 flex-1 grid-cols-[52px_1fr_20px] items-center gap-3 px-1.5 py-3 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                  >
                    {content}
                    <ChevronRightIcon size={18} className="text-ink-3" />
                  </button>
                  {onToggleWish && isbn && !owned && (
                    <button
                      type="button"
                      onClick={() => onToggleWish(book)}
                      aria-pressed={Boolean(wishIsbns?.has(isbn))}
                      aria-label={wishIsbns?.has(isbn) ? `Retirer « ${book.title} » de vos envies` : `Mettre « ${book.title} » dans vos envies`}
                      title={wishIsbns?.has(isbn) ? "Dans vos envies" : "Mettre dans mes envies"}
                      className="k-ui ml-1 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-select hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <svg viewBox="0 0 24 24" className={`size-[21px] ${wishIsbns?.has(isbn) ? "text-accent" : ""}`} aria-hidden="true">
                        <path d="M7 4h10v16l-5-4-5 4z" fill={wishIsbns?.has(isbn) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {visibleCount < results.length && (
            <div className="mt-5 grid justify-items-center gap-2">
              <Button variant="secondary" onClick={onShowMore}>
                Voir {Math.min(10, results.length - visibleCount)} résultats de plus
              </Button>
              <span className="font-ui text-xs text-ink-3">
                {visibleCount} sur {results.length}
              </span>
            </div>
          )}

          {selectionMode && selected.length > 0 && (
            <div className="k-action-bar sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 mt-4 flex md:bottom-4 items-center justify-between gap-3 rounded-[14px] border border-rule bg-surface px-4 py-3 shadow-raised">
              <span className="font-ui text-[13.5px] text-ink-2">
                {selected.length} livre{selected.length > 1 ? "s" : ""} sélectionné{selected.length > 1 ? "s" : ""}
              </span>
              <Button icon={<PlusIcon />} onClick={onAddSelected} className="whitespace-nowrap">
                Ajouter {selected.length > 1 ? `les ${selected.length}` : "ce livre"}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
