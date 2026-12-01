import { useEffect, useState, type ReactNode } from "react";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Kicker } from "../../components/ui/Display";
import { EMPTY_FILTERS, type FilterState } from "../../types/filters";
import type { UserLibrary } from "../../types/library";

interface FiltersSheetProps {
  open: boolean;
  onClose: () => void;
  filters: FilterState;
  onApply: (filters: FilterState) => void;
  genres: string[];
  libraries: UserLibrary[];
  /** Nombre de livres qui correspondraient aux filtres en cours de réglage. */
  countFor: (filters: FilterState) => number;
}

const STATUSES = [
  { value: "a_lire", label: "À lire" },
  { value: "en_cours", label: "En cours" },
  { value: "lu", label: "Lu" },
  { value: "abandonne", label: "Abandonné" },
];

const TYPES = [
  { value: "physique", label: "Papier" },
  { value: "numerique", label: "Numérique" },
  { value: "audio", label: "Audio" },
];

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`k-ui min-h-10 rounded-full border px-3.5 font-ui text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        selected ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3">
        <Kicker>{title}</Kicker>
      </legend>
      {children}
    </fieldset>
  );
}

function RangeInputs({
  label,
  value,
  onChange,
  unit,
}: {
  label: string;
  value: [number | null, number | null];
  onChange: (value: [number | null, number | null]) => void;
  unit: string;
}) {
  const parse = (text: string) => (text.trim() === "" ? null : Number(text.trim()));
  const field =
    "k-ui min-h-11 w-full rounded-[10px] border border-rule bg-raised px-3 font-text text-[15px] text-ink focus:border-ink focus:outline-none";
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="grid gap-1 font-ui text-xs text-ink-3">
        {label} — de
        <input
          type="number"
          inputMode="numeric"
          className={field}
          value={value[0] ?? ""}
          placeholder={unit}
          onChange={(event) => onChange([parse(event.target.value), value[1]])}
        />
      </label>
      <label className="grid gap-1 font-ui text-xs text-ink-3">
        à
        <input
          type="number"
          inputMode="numeric"
          className={field}
          value={value[1] ?? ""}
          placeholder={unit}
          onChange={(event) => onChange([value[0], parse(event.target.value)])}
        />
      </label>
    </div>
  );
}

/** Filtres de la collection, réglés à part puis appliqués d'un geste. */
export default function FiltersSheet({ open, onClose, filters, onApply, genres, libraries, countFor }: FiltersSheetProps) {
  const [draft, setDraft] = useState<FilterState>(filters);

  useEffect(() => {
    if (open) setDraft(filters);
  }, [open, filters]);

  const toggle = (key: "readingStatus" | "bookType" | "genre" | "libraries", value: string) =>
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value],
    }));

  const count = countFor(draft);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Filtres"
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={() => setDraft(EMPTY_FILTERS)}>
            Tout effacer
          </Button>
          <Button
            onClick={() => {
              onApply(draft);
              onClose();
            }}
          >
            Voir {count} livre{count > 1 ? "s" : ""}
          </Button>
        </>
      }
    >
      <div className="grid gap-7">
        <Group title="Statut de lecture">
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((status) => (
              <Chip key={status.value} selected={draft.readingStatus.includes(status.value)} onClick={() => toggle("readingStatus", status.value)}>
                {status.label}
              </Chip>
            ))}
          </div>
        </Group>

        <Group title="Format">
          <div className="flex flex-wrap gap-2">
            {TYPES.map((type) => (
              <Chip key={type.value} selected={draft.bookType.includes(type.value)} onClick={() => toggle("bookType", type.value)}>
                {type.label}
              </Chip>
            ))}
          </div>
        </Group>

        {libraries.length > 0 && (
          <Group title="Bibliothèques">
            <div className="flex flex-wrap gap-2">
              {libraries.map((library) => (
                <Chip key={library.id} selected={draft.libraries.includes(library.id)} onClick={() => toggle("libraries", library.id)}>
                  {library.name}
                </Chip>
              ))}
            </div>
          </Group>
        )}

        {genres.length > 0 && (
          <Group title="Genres">
            <div className="flex flex-wrap gap-2">
              {genres.map((genre) => (
                <Chip key={genre} selected={draft.genre.includes(genre)} onClick={() => toggle("genre", genre)}>
                  {genre}
                </Chip>
              ))}
            </div>
          </Group>
        )}

        <Group title="Coups de cœur">
          <div className="flex flex-wrap gap-2">
            {[
              { value: null, label: "Tous" },
              { value: true, label: "Coups de cœur" },
              { value: false, label: "Les autres" },
            ].map((option) => (
              <Chip
                key={String(option.value)}
                selected={draft.favorites === option.value}
                onClick={() => setDraft((current) => ({ ...current, favorites: option.value }))}
              >
                {option.label}
              </Chip>
            ))}
          </div>
        </Group>

        <Group title="Année et pages">
          <RangeInputs
            label="Année"
            unit="1999"
            value={draft.yearRange}
            onChange={(yearRange) => setDraft((current) => ({ ...current, yearRange }))}
          />
          <RangeInputs
            label="Pages"
            unit="100"
            value={draft.pageRange}
            onChange={(pageRange) => setDraft((current) => ({ ...current, pageRange }))}
          />
        </Group>
      </div>
    </Dialog>
  );
}
