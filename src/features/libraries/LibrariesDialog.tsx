import { BackgroundMotif, MotifWindow } from "../../illustrations/motifs";
import { useRef, useState } from "react";
import Button, { IconButton } from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { EmptyState, Kicker, Notice } from "../../components/ui/Display";
import { TextField } from "../../components/ui/Field";
import { PencilIcon, PlusIcon } from "../../components/ui/icons";
import type { UserLibrary } from "../../types/library";
import { renderLibraryIcon } from "../../utils/iconRenderer";
import { focusFirstInvalid } from "../../utils/forms";
import { LIBRARY_COLORS, LIBRARY_ICONS } from "./libraryPalette";

type LibraryInput = Omit<UserLibrary, "id" | "createdAt">;

interface LibrariesDialogProps {
  libraries: UserLibrary[];
  bookCounts?: Record<string, number>;
  onCreateLibrary: (library: LibraryInput) => Promise<string | undefined>;
  onUpdateLibrary?: (id: string, library: LibraryInput) => Promise<void>;
  onDeleteLibrary: (id: string) => Promise<void>;
  isOpen: boolean;
  onClose: () => void;
}

const COLORS = LIBRARY_COLORS;
const ICONS = LIBRARY_ICONS;

type View = { kind: "list" } | { kind: "form"; editing: UserLibrary | null } | { kind: "delete"; library: UserLibrary };

/** Bibliothèques : ranger ses livres (salon, mangas, à prêter…). */
export default function LibrariesDialog(props: LibrariesDialogProps) {
  const [view, setView] = useState<View>({ kind: "list" });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState(ICONS[0]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const openForm = (library: UserLibrary | null) => {
    setName(library?.name ?? "");
    setDescription(library?.description ?? "");
    setColor(library?.color ?? COLORS[0]);
    setIcon(library?.icon ?? ICONS[0]);
    setNameError(null);
    setError(null);
    setView({ kind: "form", editing: library });
  };

  const close = () => {
    setView({ kind: "list" });
    props.onClose();
  };

  const save = async () => {
    if (view.kind !== "form") return;
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    setName(cleanName);
    setDescription(cleanDescription);
    if (!cleanName) {
      setNameError("Donnez un nom à la bibliothèque.");
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const duplicate = props.libraries.some(
      (library) => library.id !== view.editing?.id && library.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (duplicate) {
      setNameError("Une bibliothèque porte déjà ce nom.");
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const input: LibraryInput = { name: cleanName, color, icon, ...(cleanDescription ? { description: cleanDescription } : {}) };
      if (view.editing && props.onUpdateLibrary) await props.onUpdateLibrary(view.editing.id, input);
      else if (!(await props.onCreateLibrary(input))) throw new Error("création");
      setView({ kind: "list" });
    } catch {
      setError("L'enregistrement n'a pas abouti. Vérifiez votre connexion puis réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (library: UserLibrary) => {
    setBusy(true);
    setError(null);
    try {
      await props.onDeleteLibrary(library.id);
      setView({ kind: "list" });
    } catch {
      setError("La suppression n'a pas abouti. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  };

  if (view.kind === "delete") {
    const count = props.bookCounts?.[view.library.id] ?? 0;
    return (
      <Dialog
        open={props.isOpen}
        onClose={() => setView({ kind: "list" })}
        title={`Supprimer « ${view.library.name} » ?`}
        description={
          count
            ? `Les ${count} livre${count > 1 ? "s" : ""} rangé${count > 1 ? "s" : ""} dedans restent dans votre collection : seule la bibliothèque disparaît.`
            : "Elle est vide : aucun livre n'est touché."
        }
        size="sm"
        busy={busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => setView({ kind: "list" })} disabled={busy}>
              Annuler
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void remove(view.library)}>
              Supprimer la bibliothèque
            </Button>
          </>
        }
      >
        {error && <Notice tone="error">{error}</Notice>}
      </Dialog>
    );
  }

  if (view.kind === "form") {
    return (
      <Dialog
        open={props.isOpen}
        onClose={() => setView({ kind: "list" })}
        title={view.editing ? "Modifier la bibliothèque" : "Nouvelle bibliothèque"}
        size="sm"
        busy={busy}
        footer={
          <>
            <Button variant="ghost" onClick={() => setView({ kind: "list" })} disabled={busy}>
              Annuler
            </Button>
            <Button loading={busy} onClick={() => void save()}>
              {view.editing ? "Enregistrer" : "Créer"}
            </Button>
          </>
        }
      >
        <form
          ref={formRef}
          noValidate
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField label="Nom" required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} error={nameError} hint="Par exemple : Salon, Mangas, À prêter." />
          <TextField label="Description" maxLength={120} value={description} onChange={(event) => setDescription(event.target.value)} />
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-ui text-sm font-semibold text-ink">Couleur</legend>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-label={`Couleur ${option}`}
                  aria-pressed={color === option}
                  onClick={() => setColor(option)}
                  className={`k-ui size-11 rounded-full border-2 transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    color === option ? "border-ink ring-2 ring-paper ring-inset" : "border-transparent"
                  }`}
                  style={{ backgroundColor: option }}
                />
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-ui text-sm font-semibold text-ink">Icône</legend>
            <div className="grid grid-cols-8 gap-1.5">
              {ICONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-label={`Icône ${option}`}
                  aria-pressed={icon === option}
                  onClick={() => setIcon(option)}
                  className={`k-ui grid size-11 place-items-center rounded-[10px] border transition-colors focus-visible:outline-2 focus-visible:outline-ink ${
                    icon === option ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
                  }`}
                >
                  {renderLibraryIcon(option, 20)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center gap-3 rounded-[12px] border border-rule px-4 py-3">
            <span className="grid size-10 place-items-center rounded-full text-white" style={{ backgroundColor: color }}>
              {renderLibraryIcon(icon, 20)}
            </span>
            <span className="font-display text-[19px] leading-tight text-ink">{name.trim() || "Aperçu"}</span>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <button type="submit" className="sr-only">
            Enregistrer
          </button>
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={props.isOpen}
      onClose={close}
      title="Bibliothèques"
      description="Rangez vos livres comme chez vous : un livre peut être dans plusieurs bibliothèques."
      size="md"
      motif={
        <BackgroundMotif className="w-full">
          <MotifWindow />
        </BackgroundMotif>
      }
      footer={
        <Button icon={<PlusIcon />} onClick={() => openForm(null)}>
          Nouvelle bibliothèque
        </Button>
      }
    >
      {props.libraries.length === 0 ? (
        <EmptyState title="Aucune bibliothèque">Créez-en une pour ranger vos livres : salon, mangas, à prêter…</EmptyState>
      ) : (
        <>
          <Kicker>
            {props.libraries.length} bibliothèque{props.libraries.length > 1 ? "s" : ""}
          </Kicker>
          <ul className="mt-3 border-t border-ink">
            {props.libraries.map((library) => {
              const count = props.bookCounts?.[library.id] ?? 0;
              return (
                <li key={library.id} className="grid grid-cols-[40px_1fr_auto] items-center gap-3 border-b border-rule py-3">
                  <span className="grid size-10 place-items-center rounded-full text-white" style={{ backgroundColor: library.color || COLORS[0] }}>
                    {renderLibraryIcon(library.icon || "BK", 20)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-[18px] leading-tight text-ink">{library.name}</span>
                    <span className="block truncate font-ui text-[13px] text-ink-2">
                      {count} livre{count > 1 ? "s" : ""}
                      {library.description ? ` · ${library.description}` : ""}
                    </span>
                  </span>
                  <span className="flex">
                    <IconButton label={`Modifier ${library.name}`} onClick={() => openForm(library)}>
                      <PencilIcon />
                    </IconButton>
                    <IconButton label={`Supprimer ${library.name}`} onClick={() => setView({ kind: "delete", library })}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </IconButton>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}
