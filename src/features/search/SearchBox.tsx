import { useEffect, useState, type FormEvent } from "react";
import { Spinner } from "../../components/ui/Button";
import { CloseIcon, ScanIcon, SearchIcon } from "../../components/ui/icons";
import { detectIsbn } from "../../utils/searchQuery";

interface SearchBoxProps {
  /** Texte de la dernière recherche, pour le garder affiché. */
  initialQuery?: string;
  onSearchText: (query: string) => void;
  onSearchIsbn: (isbn: string) => void;
  onScan: () => void;
  loading?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** Une seule barre : titre, auteur ou ISBN ; l'ISBN est reconnu tout seul. */
export default function SearchBox({
  initialQuery = "",
  onSearchText,
  onSearchIsbn,
  onScan,
  loading = false,
  disabled = false,
  autoFocus = false,
}: SearchBoxProps) {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    setQuery(trimmed);
    if (!trimmed || disabled) return;
    const isbn = detectIsbn(trimmed);
    if (isbn) onSearchIsbn(isbn);
    else onSearchText(trimmed);
  };

  return (
    <form role="search" onSubmit={submit} className="relative">
      <label htmlFor="kodeks-recherche" className="sr-only">
        Rechercher un livre par titre, auteur ou ISBN
      </label>
      <SearchIcon size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
      <input
        id="kodeks-recherche"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoFocus={autoFocus}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Titre, auteur ou ISBN"
        disabled={disabled}
        className="k-ui min-h-[52px] w-full rounded-[12px] border border-rule bg-raised pl-11 pr-24 font-text text-[16px] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] duration-200 [&::-webkit-search-cancel-button]:hidden hover:border-ink-3 focus:border-ink focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--k-ink)_12%,transparent)] focus:outline-none disabled:opacity-50"
      />
      <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center">
        {query && !loading && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Effacer la recherche"
            title="Effacer"
            className="k-ui grid size-10 place-items-center rounded-[8px] text-ink-3 transition-colors hover:bg-ink/[0.07] hover:text-ink"
          >
            <CloseIcon size={18} />
          </button>
        )}
        {loading ? (
          <span className="grid size-10 place-items-center text-ink" role="status" aria-label="Recherche en cours">
            <Spinner />
          </span>
        ) : (
          <button
            type="button"
            onClick={onScan}
            disabled={disabled}
            aria-label="Scanner un code-barres"
            title="Scanner un code-barres"
            className="k-ui grid size-10 place-items-center rounded-[8px] text-ink transition-colors hover:bg-ink/[0.07] disabled:opacity-40"
          >
            <ScanIcon size={21} />
          </button>
        )}
      </div>
      <button type="submit" className="sr-only">
        Rechercher
      </button>
    </form>
  );
}
