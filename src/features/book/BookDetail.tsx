import { useEffect, useState } from "react";
import BookCover from "../../components/BookCover";
import type { ReadingStatus } from "../../components/BookMetadata";
import Button, { IconButton } from "../../components/ui/Button";
import { SeriesLabel } from "../../components/ui/Display";
import { BackIcon, CheckIcon, PlusIcon, ShareIcon } from "../../components/ui/icons";
import type { SearchBook } from "../../types/searchBook";
import { simplifyStatus } from "../../utils/readingStatus";
import { languageLabel, yearOf } from "../../utils/searchQuery";

interface BookDetailProps {
  book: SearchBook;
  backLabel: string;
  onBack: () => void;
  /** Le livre est déjà dans la collection de l'utilisateur. */
  owned: boolean;
  ownedStatus?: ReadingStatus;
  ownedIsRead?: boolean;
  onStatusChange?: (status: ReadingStatus) => void;
  onAdd: () => void;
  adding: boolean;
  onOpenCollection: () => void;
  /** Liste d'envies : présent dans la liste, et bascule. */
  wished?: boolean;
  onToggleWish?: () => void;
}

const SOURCE_NAMES: Record<string, string> = { bnf: "BnF", google: "Google Books", openlibrary: "Open Library" };

const STATUS_OPTIONS: Array<{ value: ReadingStatus; label: string }> = [
  { value: "a_lire", label: "À lire" },
  { value: "en_cours", label: "En cours" },
  { value: "lu", label: "Lu" },
  { value: "abandonne", label: "Abandonné" },
];

export default function BookDetail({
  book,
  backLabel,
  onBack,
  owned,
  ownedStatus,
  ownedIsRead,
  onStatusChange,
  onAdd,
  adding,
  onOpenCollection,
  wished = false,
  onToggleWish,
}: BookDetailProps) {
  const [expanded, setExpanded] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const description = book.description?.trim();
  const longDescription = (description?.length ?? 0) > 320;

  useEffect(() => {
    setExpanded(false);
    window.scrollTo({ top: 0 });
  }, [book.isbn, book.title]);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: book.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote("Lien copié");
    } catch {
      setShareNote(null);
    }
    window.setTimeout(() => setShareNote(null), 2500);
  };

  const facts: Array<[string, string | undefined]> = [
    ["Éditeur", book.publisher],
    ["Parution", yearOf(book.publishedDate) ?? book.publishedDate],
    ["Pages", book.pageCount ? String(book.pageCount) : undefined],
    ["Collection", book.collection],
    ["Langue", languageLabel(book.language)],
    ["ISBN", book.isbn && !/^(manual_|google_|openlib_)/.test(book.isbn) ? book.isbn : undefined],
  ];
  const sources = [...new Set((book.metadataSources ?? []).map((source) => SOURCE_NAMES[source.toLowerCase()] ?? source))];
  const genres = [...new Set(book.categories ?? [])].slice(0, 6);

  return (
    <article className="mx-auto max-w-3xl pb-28">
      <div className="flex items-center justify-between py-2">
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack} className="-ml-2 px-2">
          {backLabel}
        </Button>
        <span className="flex items-center gap-1">
          {shareNote && (
            <span role="status" className="font-ui text-xs text-ink-2">
              {shareNote}
            </span>
          )}
          <IconButton label="Partager ce livre" onClick={share}>
            <ShareIcon />
          </IconButton>
        </span>
      </div>

      <div className="md:grid md:grid-cols-[220px_1fr] md:gap-10">
        <div className="flex justify-center pb-5 pt-2 md:block md:pt-4">
          <BookCover
            title={book.title}
            authors={book.authors}
            isbn={book.isbn}
            customCoverUrl={book.customCoverUrl ?? book.imageLinks?.thumbnail}
            className="w-40 rounded-[3px_6px_6px_3px] shadow-cover sm:w-48 md:w-full"
          />
        </div>

        <div>
          <h1 className="text-center font-display text-[2.6rem] leading-[1.02] tracking-[-0.015em] text-ink md:text-left md:text-5xl">
            {book.title}
          </h1>
          {book.authors?.length ? (
            <p className="mt-2 text-center font-text text-[16px] text-ink-2 md:text-left">{book.authors.join(", ")}</p>
          ) : null}
          {(book.series || book.volume) && (
            <p className="mt-2 text-center md:text-left">
              <SeriesLabel series={book.series} volume={book.volume} />
            </p>
          )}

          {description && (
            <div className="mt-6">
              <p
                className={`font-text text-[16px] leading-[1.65] text-ink first-letter:float-left first-letter:pr-1.5 first-letter:pt-1 first-letter:font-display first-letter:text-[3.3em] first-letter:leading-[0.8] first-letter:text-accent ${
                  longDescription && !expanded ? "line-clamp-6" : ""
                }`}
              >
                {description}
              </p>
              {longDescription && (
                <Button variant="link" size="sm" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
                  {expanded ? "Réduire" : "Lire la suite"}
                </Button>
              )}
            </div>
          )}

          <dl className="mt-6 border-t border-ink">
            {facts
              .filter((fact): fact is [string, string] => Boolean(fact[1]))
              .map(([label, value]) => (
                <div key={label} className="grid grid-cols-[112px_1fr] gap-3 border-b border-rule py-2.5">
                  <dt className="self-center font-ui text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{label}</dt>
                  <dd className="font-text text-[15px] tabular-nums text-ink">{value}</dd>
                </div>
              ))}
          </dl>

          {genres.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Genres">
              {genres.map((genre) => (
                <li key={genre} className="rounded-full border border-rule px-2.5 py-1 font-ui text-xs text-ink-2">
                  {genre}
                </li>
              ))}
            </ul>
          )}
          {sources.length > 0 && <p className="mt-3 font-ui text-xs text-ink-3">Sources : {sources.join(", ")}</p>}
        </div>
      </div>

      <div className="k-action-bar fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-surface/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto max-w-3xl">
          {owned ? (
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button variant="secondary" icon={<CheckIcon />} onClick={onOpenCollection}>
                Dans votre collection
              </Button>
              {onStatusChange && (
                <label className="relative">
                  <span className="sr-only">Statut de lecture</span>
                  <select
                    value={simplifyStatus(ownedStatus, ownedIsRead)}
                    onChange={(event) => onStatusChange(event.target.value as ReadingStatus)}
                    className="k-ui min-h-12 cursor-pointer appearance-none rounded-[10px] border border-ink bg-transparent pl-4 pr-9 font-ui text-[15px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2" aria-hidden="true">
                    <path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </label>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button block icon={<PlusIcon />} loading={adding} loadingLabel="Ajout…" onClick={onAdd}>
                Ajouter à ma collection
              </Button>
              {onToggleWish && (
                <button
                  type="button"
                  onClick={onToggleWish}
                  aria-pressed={wished}
                  title={wished ? "Toucher pour retirer de vos envies" : "Mettre dans ma liste d'envies"}
                  className={`k-ui inline-flex min-h-12 items-center gap-2 rounded-[10px] border px-4 font-ui text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink ${
                    wished ? "border-ink bg-select text-ink hover:bg-ink/[0.1]" : "border-ink text-ink hover:bg-ink hover:text-paper"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className={`size-[20px] ${wished ? "text-accent" : ""}`} aria-hidden="true">
                    <path d="M7 4h10v16l-5-4-5 4z" fill={wished ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
                  </svg>
                  {wished ? "Dans mes envies" : "Envie"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
