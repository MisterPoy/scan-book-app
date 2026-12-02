import type { UserLibrary } from "../../types/library";

interface LibraryChipsProps {
  libraries: UserLibrary[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

/** Pastilles à cocher pour choisir une ou plusieurs bibliothèques. */
export default function LibraryChips({ libraries, selected, onChange }: LibraryChipsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {libraries.map((library) => {
        const isSelected = selected.includes(library.id);
        return (
          <button
            key={library.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(isSelected ? selected.filter((id) => id !== library.id) : [...selected, library.id])}
            className={`k-ui inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 font-ui text-[13.5px] font-medium transition-colors ${
              isSelected ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
            }`}
          >
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: library.color }} />
            {library.name}
          </button>
        );
      })}
    </div>
  );
}
