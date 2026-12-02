import { useEffect, useRef, useState, type FormEvent } from "react";
import Button from "../../components/ui/Button";
import { TextField } from "../../components/ui/Field";
import { PlusIcon } from "../../components/ui/icons";
import type { UserLibrary } from "../../types/library";

interface LibraryChipsProps {
  libraries: UserLibrary[];
  selected: string[];
  onChange: (ids: string[]) => void;
  /**
   * Crée une bibliothèque sur le moment (au scan d'un livre ou d'une pile) ;
   * renvoie son identifiant. Elle est alors cochée d'office.
   */
  onCreate?: (name: string) => Promise<string | undefined>;
}

/** Pastilles à cocher pour choisir une ou plusieurs bibliothèques, et en créer une. */
export default function LibraryChips({ libraries, selected, onChange, onCreate }: LibraryChipsProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Échap dans le champ annule la création sans fermer la fenêtre d'ajout
  // (la fenêtre écoute Échap sur son panneau : on l'arrête avant).
  useEffect(() => {
    const input = inputRef.current;
    if (!creating || !input) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setCreating(false);
      setName("");
      setError(null);
    };
    input.addEventListener("keydown", onEscape);
    return () => input.removeEventListener("keydown", onEscape);
  }, [creating]);

  const closeForm = () => {
    setCreating(false);
    setName("");
    setError(null);
  };

  // Pas de <form> : ces pastilles sont souvent déjà dans un formulaire.
  const create = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!onCreate) return;
    const clean = name.trim().replace(/\s+/g, " ");
    setName(clean);
    if (!clean) {
      setError("Donnez un nom à la bibliothèque.");
      inputRef.current?.focus();
      return;
    }
    const existing = libraries.find((library) => library.name.localeCompare(clean, "fr", { sensitivity: "base" }) === 0);
    if (existing) {
      // Elle existe déjà : on la coche simplement.
      if (!selected.includes(existing.id)) onChange([...selected, existing.id]);
      closeForm();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await onCreate(clean);
      if (!id) throw new Error("création");
      onChange([...selected, id]);
      closeForm();
    } catch {
      setError("La bibliothèque n'a pas pu être créée. Vérifiez votre connexion puis réessayez.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-3">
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
        {onCreate && !creating && (
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            className="k-ui inline-flex min-h-10 items-center gap-1.5 rounded-full border border-dashed border-ink-3 px-3.5 font-ui text-[13.5px] font-semibold text-ink transition-colors hover:border-ink hover:bg-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <PlusIcon size={16} />
            Nouvelle bibliothèque
          </button>
        )}
      </div>

      {onCreate && creating && (
        <div className="grid gap-2 rounded-[12px] border border-rule bg-surface p-3">
          <TextField
            ref={inputRef}
            label="Nom de la nouvelle bibliothèque"
            placeholder="Ex. BD, Mangas, Salon…"
            value={name}
            maxLength={60}
            error={error ?? undefined}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") void create(event);
            }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={closeForm} disabled={saving}>
              Annuler
            </Button>
            <Button size="sm" onClick={() => void create()} loading={saving} loadingLabel="Création…">
              Créer et cocher
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
