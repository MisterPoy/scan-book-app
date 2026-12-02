import { useId, useState, type ChangeEvent, type ReactNode } from "react";
import BookCover from "../../components/BookCover";
import type { BookType, ReadingStatus } from "../../components/BookMetadata";
import Button from "../../components/ui/Button";
import { Kicker, Notice, SeriesLabel } from "../../components/ui/Display";
import { BackIcon, CameraIcon, ChevronRightIcon, PencilIcon } from "../../components/ui/icons";
import { seriesInfo } from "../../utils/collectionView";
import { resizeImage } from "../../firebase";
import type { UserLibrary } from "../../types/library";
import { simplifyStatus } from "../../utils/readingStatus";
import { languageLabel, yearOf } from "../../utils/searchQuery";
import { compactVolumes, isLoanOverdue, LOAN_REMINDER_CHOICES, loanLabel, loanReminderLabel, type Loan } from "../../utils/shelfChecks";
import Dialog from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/Field";

export interface OwnedBookData {
  isbn: string;
  title: string;
  authors: string[];
  addedAt: string;
  isRead: boolean;
  readingStatus?: ReadingStatus;
  bookType?: BookType;
  customCoverUrl?: string;
  coverSource?: string;
  coverRetrievedAt?: string;
  publisher?: string;
  publishedDate?: string;
  pageCount?: number;
  description?: string;
  genre?: string;
  tags?: string[];
  categories?: string[];
  personalNote?: string;
  notes?: string;
  libraries?: string[];
  series?: string;
  volume?: string;
  collection?: string;
  language?: string;
  isFavorite?: boolean;
  isManualEntry?: boolean;
  loan?: Loan;
  readAt?: string;
}

interface OwnedBookProps {
  book: OwnedBookData;
  libraries: UserLibrary[];
  onBack: () => void;
  onStatusChange: (status: ReadingStatus) => void;
  onTypeChange: (type: BookType) => void;
  onToggleFavorite: () => void;
  onLibraryToggle: (libraryId: string) => void;
  onEdit: () => void;
  onRemove: () => void;
  onUpdateCover: (cover: string | null) => void;
  /** Prête le livre (nom, délai de rappel) ou le marque comme rendu (null). */
  onLend: (to: string | null, remindDays?: number | null) => void;
  /** Série du livre dans la collection (fiche du catalogue ou titre numéroté). */
  series?: OwnedSeries;
  onOpenSeries?: (name: string) => void;
  /** Ouvre un autre tome de la série. */
  onOpenVolume?: (isbn: string) => void;
}

export interface OwnedSeries {
  name: string;
  volume?: string;
  count: number;
  missing: number[];
  previous?: OwnedBookData;
  next?: OwnedBookData;
}

/** Bloc « Série » de la fiche : nom, tome, tomes voisins, lien vers toute la série. */
function SeriesBlock({
  series,
  onOpenSeries,
  onOpenVolume,
}: {
  series: OwnedSeries;
  onOpenSeries?: (name: string) => void;
  onOpenVolume?: (isbn: string) => void;
}) {
  const neighbour = (book: OwnedBookData | undefined, label: string, side: "prev" | "next") =>
    book && onOpenVolume ? (
      <button
        type="button"
        onClick={() => onOpenVolume(book.isbn)}
        className="k-ui inline-flex min-h-11 items-center gap-1 rounded-full border border-rule px-3.5 font-ui text-[13.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {side === "prev" && <BackIcon size={16} />}
        {label}
        {side === "next" && <ChevronRightIcon size={16} />}
      </button>
    ) : null;
  const volumeOf = (book?: OwnedBookData) => (book ? seriesInfo(book).volume : undefined);
  return (
    <section aria-label="Série" className="rounded-[14px] border border-rule bg-surface p-4">
      <Kicker>Série</Kicker>
      <p className="mt-2 font-display text-[1.5rem] leading-tight text-ink">
        {series.name}
        {series.volume && <span className="ml-2 font-text text-[18px] italic text-accent-ink">tome {series.volume}</span>}
      </p>
      <p className="mt-1 font-ui text-[13px] text-ink-2">
        {series.count} tome{series.count > 1 ? "s" : ""} dans votre collection
        {series.missing.length > 0 && ` · manque${series.missing.length > 1 ? "nt" : ""} ${compactVolumes(series.missing)}`}
      </p>
      {(series.previous || series.next) && (
        <div className="mt-3 flex items-center justify-between gap-2">
          {neighbour(series.previous, volumeOf(series.previous) ? `Tome ${volumeOf(series.previous)}` : "Précédent", "prev") ?? <span />}
          {neighbour(series.next, volumeOf(series.next) ? `Tome ${volumeOf(series.next)}` : "Suivant", "next")}
        </div>
      )}
      {onOpenSeries && (
        <Button variant="secondary" block className="mt-3" onClick={() => onOpenSeries(series.name)}>
          Voir toute la série
        </Button>
      )}
    </section>
  );
}

const STATUSES: Array<{ value: ReadingStatus; label: string }> = [
  { value: "a_lire", label: "À lire" },
  { value: "en_cours", label: "En cours" },
  { value: "lu", label: "Lu" },
  { value: "abandonne", label: "Abandonné" },
];

const TYPES: Array<{ value: BookType; label: string }> = [
  { value: "physique", label: "Papier" },
  { value: "numerique", label: "Numérique" },
  { value: "audio", label: "Audio" },
];

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <span id={id}>
        <Kicker>{label}</Kicker>
      </span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="grid rounded-[12px] border border-rule p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`k-ui min-h-11 rounded-[9px] px-1 font-ui text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              value === option.value ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.07] hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <Kicker>{title}</Kicker>
      {children}
    </section>
  );
}

/** Fiche d'un livre de la collection : lecture, rangement, couverture, note. */
export default function OwnedBook({
  book,
  libraries,
  onBack,
  onStatusChange,
  onTypeChange,
  onToggleFavorite,
  onLibraryToggle,
  onEdit,
  onRemove,
  onUpdateCover,
  onLend,
  series,
  onOpenSeries,
  onOpenVolume,
}: OwnedBookProps) {
  const [lendOpen, setLendOpen] = useState(false);
  const [remindDays, setRemindDays] = useState<number | null>(30);
  const [borrower, setBorrower] = useState("");
  const [borrowerError, setBorrowerError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const description = book.description?.replace(/<[^>]*>/g, "").trim();
  const note = book.personalNote || book.notes;
  const ownLibraries = libraries.filter((library) => book.libraries?.includes(library.id));
  const otherLibraries = libraries.filter((library) => !book.libraries?.includes(library.id));

  const handleCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCoverError("Choisissez un fichier image (JPEG, PNG ou WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverError("L'image doit faire moins de 5 Mo.");
      return;
    }
    setCoverError(null);
    setUploading(true);
    try {
      onUpdateCover(await resizeImage(file, 400, 0.8));
    } catch {
      setCoverError("L'image n'a pas pu être traitée. Essayez une autre photo.");
    } finally {
      setUploading(false);
    }
  };

  const facts: Array<[string, string | undefined]> = [
    ["Éditeur", book.publisher],
    ["Parution", yearOf(book.publishedDate) ?? book.publishedDate],
    ["Pages", book.pageCount ? String(book.pageCount) : undefined],
    ["Collection", book.collection],
    ["Genre", book.genre],
    ["Langue", languageLabel(book.language)],
    ["ISBN", book.isManualEntry || /^(manual_|google_|openlib_)/.test(book.isbn) ? undefined : book.isbn],
  ];

  return (
    <article className="mx-auto max-w-3xl pb-10">
      <div className="py-2">
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack} className="-ml-2 px-2">
          Collection
        </Button>
      </div>

      <div className="md:grid md:grid-cols-[220px_1fr] md:gap-10">
        <div className="grid justify-items-center gap-3 pb-5 pt-2 md:block md:pt-4">
          <BookCover
            title={book.title}
            authors={book.authors}
            isbn={book.isbn}
            customCoverUrl={book.customCoverUrl}
            className="w-40 rounded-[3px_6px_6px_3px] shadow-cover sm:w-48 md:w-full"
          />
          <div className="flex flex-wrap justify-center gap-x-2 md:mt-3 md:justify-start">
            <label className="k-ui inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-2 font-ui text-sm font-semibold text-ink underline decoration-accent decoration-2 underline-offset-[5px] hover:text-accent-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink">
              <CameraIcon size={18} />
              {uploading ? "Traitement…" : "Changer la couverture"}
              <input type="file" accept="image/*" className="sr-only" onChange={handleCover} disabled={uploading} />
            </label>
            {book.customCoverUrl && (
              <Button variant="link" size="sm" onClick={() => onUpdateCover(null)}>
                Image d'origine
              </Button>
            )}
          </div>
          {coverError && <Notice tone="error">{coverError}</Notice>}
          {book.coverSource === "BnF" && (
            <p className="text-center font-ui text-xs text-ink-3 md:text-left">
              Couverture : Bibliothèque nationale de France
              {book.coverRetrievedAt ? ` · ${book.coverRetrievedAt}` : ""}
            </p>
          )}
        </div>

        <div className="grid gap-7">
          <header>
            <h1 className="text-center font-display text-[2.4rem] leading-[1.03] tracking-[-0.015em] text-ink md:text-left md:text-5xl">
              {book.title}
            </h1>
            <p className="mt-2 text-center font-text text-[16px] text-ink-2 md:text-left">
              {book.authors?.join(", ") || "Auteur inconnu"}
            </p>
            {!series && (book.series || book.volume) && (
              <p className="mt-2 text-center md:text-left">
                <SeriesLabel series={book.series} volume={book.volume} />
              </p>
            )}
          </header>

          {series && <SeriesBlock series={series} onOpenSeries={onOpenSeries} onOpenVolume={onOpenVolume} />}

          <Segmented
            label="Statut de lecture"
            value={simplifyStatus(book.readingStatus, book.isRead) as ReadingStatus}
            options={STATUSES}
            onChange={onStatusChange}
          />
          <Segmented label="Format" value={book.bookType ?? "physique"} options={TYPES} onChange={onTypeChange} />

          <button
            type="button"
            aria-pressed={Boolean(book.isFavorite)}
            onClick={onToggleFavorite}
            className="k-ui flex min-h-12 items-center gap-3 rounded-[12px] border border-rule px-4 text-left transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <svg viewBox="0 0 24 24" className={`size-[22px] ${book.isFavorite ? "text-accent" : "text-ink-3"}`} aria-hidden="true">
              <path
                d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"
                fill={book.isFavorite ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-ui text-[15px] font-semibold text-ink">
              {book.isFavorite ? "Coup de cœur" : "Marquer comme coup de cœur"}
            </span>
          </button>

          <Section title="Prêt">
            {book.loan ? (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3 ${
                  isLoanOverdue(book.loan) ? "border-accent/60" : "border-rule"
                }`}
              >
                <p className="font-text text-[15px] text-ink">
                  {loanLabel(book.loan)}
                  <span className={`block font-ui text-xs ${isLoanOverdue(book.loan) ? "text-accent-ink" : "text-ink-3"}`}>
                    {isLoanOverdue(book.loan) ? "Pensez à le récupérer." : loanReminderLabel(book.loan)}
                  </span>
                </p>
                <Button variant="secondary" size="sm" onClick={() => onLend(null)}>
                  Il est revenu
                </Button>
              </div>
            ) : (
              <div>
                <Button variant="secondary" onClick={() => setLendOpen(true)}>
                  Prêter ce livre
                </Button>
              </div>
            )}
          </Section>

          <Section title="Bibliothèques">
            {ownLibraries.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {ownLibraries.map((library) => (
                  <li key={library.id}>
                    <button
                      type="button"
                      onClick={() => onLibraryToggle(library.id)}
                      aria-label={`Retirer de ${library.name}`}
                      className="k-ui inline-flex min-h-10 items-center gap-2 rounded-full border border-ink px-3.5 font-ui text-[13.5px] font-semibold text-ink transition-colors hover:bg-ink hover:text-paper"
                    >
                      <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: library.color }} />
                      {library.name}
                      <span aria-hidden="true" className="text-ink-3">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-text text-[14px] text-ink-3">Ce livre n'est rangé dans aucune bibliothèque.</p>
            )}
            {otherLibraries.length > 0 && (
              <label className="relative mt-1 block">
                <span className="sr-only">Ajouter à une bibliothèque</span>
                <select
                  value=""
                  onChange={(event) => event.target.value && onLibraryToggle(event.target.value)}
                  className="k-ui min-h-11 w-full cursor-pointer appearance-none rounded-[10px] border border-rule bg-raised pl-3.5 pr-9 font-ui text-[14px] text-ink hover:border-ink-3 focus:border-ink focus:outline-none"
                >
                  <option value="">Ajouter à une bibliothèque…</option>
                  {otherLibraries.map((library) => (
                    <option key={library.id} value={library.id}>
                      {library.name}
                    </option>
                  ))}
                </select>
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-2" aria-hidden="true">
                  <path d="m7 10 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </label>
            )}
          </Section>

          {note && (
            <Section title="Note personnelle">
              <p className="whitespace-pre-wrap rounded-[12px] border border-rule bg-surface p-4 font-text text-[15px] leading-relaxed text-ink">
                {note}
              </p>
            </Section>
          )}

          {description && (
            <Section title="Résumé">
              <p
                className={`font-text text-[16px] leading-[1.65] text-ink first-letter:float-left first-letter:pr-1.5 first-letter:pt-1 first-letter:font-display first-letter:text-[3.3em] first-letter:leading-[0.8] first-letter:text-accent ${
                  description.length > 320 && !expanded ? "line-clamp-6" : ""
                }`}
              >
                {description}
              </p>
              {description.length > 320 && (
                <div>
                  <Button variant="link" size="sm" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
                    {expanded ? "Réduire" : "Lire la suite"}
                  </Button>
                </div>
              )}
            </Section>
          )}

          <dl className="border-t border-ink">
            {facts
              .filter((fact): fact is [string, string] => Boolean(fact[1]))
              .map(([label, value]) => (
                <div key={label} className="grid grid-cols-[112px_1fr] gap-3 border-b border-rule py-2.5">
                  <dt className="self-center font-ui text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-3">{label}</dt>
                  <dd className="font-text text-[15px] tabular-nums text-ink">{value}</dd>
                </div>
              ))}
          </dl>

          {(book.tags?.length || book.categories?.length) ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Tags et catégories">
              {[...new Set([...(book.tags ?? []), ...(book.categories ?? [])])].map((tag) => (
                <li key={tag} className="rounded-full border border-rule px-2.5 py-1 font-ui text-xs text-ink-2">
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="grid gap-3 border-t border-rule pt-5">
            <p className="font-ui text-xs text-ink-3">Ajouté le {new Date(book.addedAt).toLocaleDateString("fr-FR")}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<PencilIcon />} onClick={onEdit}>
                Modifier le livre
              </Button>
              <Button variant="danger" onClick={onRemove}>
                Retirer de la collection
              </Button>
            </div>
          </div>
        </div>
      </div>
      <Dialog
        open={lendOpen}
        onClose={() => setLendOpen(false)}
        title="Prêter ce livre"
        description={`« ${book.title} » sera noté comme prêté. Kodeks vous le rappellera dans l'app au bout du délai choisi (rien n'est envoyé à la personne).`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setLendOpen(false)}>
              Annuler
            </Button>
            <Button
              onClick={() => {
                const name = borrower.trim();
                if (!name) {
                  setBorrowerError("Indiquez à qui vous le prêtez.");
                  return;
                }
                onLend(name, remindDays);
                setBorrower("");
                setRemindDays(30);
                setBorrowerError(null);
                setLendOpen(false);
              }}
            >
              Noter le prêt
            </Button>
          </>
        }
      >
        <TextField
          label="Prêté à"
          autoFocus
          value={borrower}
          maxLength={60}
          onChange={(event) => setBorrower(event.target.value)}
          onBlur={() => setBorrower((value) => value.trim())}
          error={borrowerError}
          hint="Un prénom suffit."
        />
        <fieldset className="mt-5 grid gap-2">
          <legend className="mb-2 font-ui text-sm font-semibold text-ink">Me le rappeler dans</legend>
          <div className="flex flex-wrap gap-2">
            {LOAN_REMINDER_CHOICES.map((choice) => (
              <button
                key={choice.label}
                type="button"
                aria-pressed={remindDays === choice.days}
                onClick={() => setRemindDays(choice.days)}
                className={`k-ui inline-flex min-h-10 items-center rounded-full border px-3.5 font-ui text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  remindDays === choice.days ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
                }`}
              >
                {choice.label}
              </button>
            ))}
          </div>
        </fieldset>
      </Dialog>
    </article>
  );
}
