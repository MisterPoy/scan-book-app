import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import BookCover from "../../components/BookCover";
import type { BookType, ReadingStatus } from "../../components/BookMetadata";
import GenreSelector from "../../components/GenreSelector";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Kicker, Notice } from "../../components/ui/Display";
import { TextAreaField, TextField } from "../../components/ui/Field";
import { CameraIcon } from "../../components/ui/icons";
import { resizeImage } from "../../firebase";
import type { UserLibrary } from "../../types/library";
import { focusFirstInvalid } from "../../utils/forms";
import { simplifyStatus } from "../../utils/readingStatus";
import type { BookFormValues } from "../../utils/bookForm";

interface BookFormDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  values: BookFormValues;
  onChange: (values: BookFormValues) => void;
  /** Appelé avec des valeurs déjà nettoyées (espaces retirés). */
  onSubmit: (values: BookFormValues) => void | Promise<void>;
  submitLabel: string;
  busy?: boolean;
  genres: string[];
  libraries: UserLibrary[];
  /** Texte en tête (ex. : connexion nécessaire pour enregistrer). */
  notice?: ReactNode;
  /** Identifiant affiché en lecture seule (modification). */
  identifier?: string;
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

function Choice<T extends string>({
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
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-ui text-sm font-semibold text-ink">{label}</legend>
      <div className="grid rounded-[12px] border border-rule p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={`k-ui min-h-11 rounded-[9px] px-1 font-ui text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              value === option.value ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.07] hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function clean(values: BookFormValues): BookFormValues {
  const trimmed = { ...values };
  for (const key of Object.keys(trimmed) as Array<keyof BookFormValues>) {
    const value = trimmed[key];
    if (typeof value === "string") (trimmed[key] as string) = value.trim();
  }
  return trimmed;
}

/** Formulaire d'un livre : ajout à la main et modification. */
export default function BookFormDialog(props: BookFormDialogProps) {
  const { values } = props;
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [coverError, setCoverError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof BookFormValues>(key: K, value: BookFormValues[K]) =>
    props.onChange({ ...values, [key]: value });

  const submit = async () => {
    const cleaned = clean(values);
    props.onChange(cleaned);
    const next: Record<string, string> = {};
    if (!cleaned.title) next.title = "Indiquez le titre du livre.";
    if (cleaned.pageCount && !/^\d+$/.test(cleaned.pageCount)) next.pageCount = "Un nombre entier, sans espace.";
    if (cleaned.publishedDate && !/\d{4}/.test(cleaned.publishedDate)) next.publishedDate = "Indiquez au moins l'année (ex. 2021).";
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    await props.onSubmit(cleaned);
  };

  const handleCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setCoverError("Choisissez un fichier image (JPEG, PNG ou WebP).");
    if (file.size > 5 * 1024 * 1024) return setCoverError("L'image doit faire moins de 5 Mo.");
    setCoverError(null);
    setUploading(true);
    try {
      set("customCoverUrl", await resizeImage(file, 400, 0.8));
    } catch {
      setCoverError("L'image n'a pas pu être traitée. Essayez une autre photo.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={props.title}
      size="lg"
      busy={props.busy}
      footer={
        <>
          <Button variant="ghost" onClick={props.onClose} disabled={props.busy}>
            Annuler
          </Button>
          <Button loading={props.busy} onClick={() => void submit()}>
            {props.submitLabel}
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="grid gap-7 md:grid-cols-[180px_1fr]"
      >
        <div className="grid content-start justify-items-center gap-3">
          <BookCover
            title={values.title || "Nouveau livre"}
            authors={values.authors ? values.authors.split(",") : []}
            customCoverUrl={values.customCoverUrl || undefined}
            className="w-36 rounded-[3px_6px_6px_3px] shadow-cover md:w-full"
          />
          <label className="k-ui inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-2 font-ui text-sm font-semibold text-ink underline decoration-accent decoration-2 underline-offset-[5px] hover:text-accent-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink">
            <CameraIcon size={18} />
            {uploading ? "Traitement…" : values.customCoverUrl ? "Changer l'image" : "Ajouter une image"}
            <input type="file" accept="image/*" className="sr-only" onChange={handleCover} disabled={uploading} />
          </label>
          {values.customCoverUrl && (
            <Button variant="link" size="sm" onClick={() => set("customCoverUrl", "")}>
              Retirer l'image
            </Button>
          )}
          {coverError && <Notice tone="error">{coverError}</Notice>}
          <p className="text-center font-ui text-xs text-ink-3">Sans image, Kodeks compose une couverture avec le titre.</p>
        </div>

        <div className="grid gap-5">
          {props.notice}
          {props.identifier && (
            <p className="font-ui text-xs text-ink-3">
              Identifiant : <span className="break-all font-mono text-ink-2">{props.identifier}</span>
            </p>
          )}

          <TextField label="Titre" required value={values.title} onChange={(event) => set("title", event.target.value)} error={errors.title} />
          <TextField
            label="Auteurs"
            value={values.authors}
            onChange={(event) => set("authors", event.target.value)}
            hint="Séparés par des virgules."
          />
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <TextField label="Série" value={values.series} onChange={(event) => set("series", event.target.value)} />
            <TextField label="Tome" inputMode="numeric" value={values.volume} onChange={(event) => set("volume", event.target.value)} />
          </div>
          <TextField label="Éditeur" value={values.publisher} onChange={(event) => set("publisher", event.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Année"
              inputMode="numeric"
              value={values.publishedDate}
              onChange={(event) => set("publishedDate", event.target.value)}
              error={errors.publishedDate}
            />
            <TextField
              label="Pages"
              inputMode="numeric"
              value={values.pageCount}
              onChange={(event) => set("pageCount", event.target.value)}
              error={errors.pageCount}
            />
          </div>

          <Choice
            label="Statut de lecture"
            value={simplifyStatus(values.readingStatus) as ReadingStatus}
            options={STATUSES}
            onChange={(value) => set("readingStatus", value)}
          />
          <Choice label="Format" value={values.bookType} options={TYPES} onChange={(value) => set("bookType", value)} />

          <div className="grid gap-2">
            <span className="font-ui text-sm font-semibold text-ink">Genre</span>
            <GenreSelector id="formulaire-genre" value={values.genre} onChange={(genre) => set("genre", genre)} usedGenres={props.genres} />
          </div>

          {props.libraries.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2">
                <Kicker>Bibliothèques</Kicker>
              </legend>
              <div className="flex flex-wrap gap-2">
                {props.libraries.map((library) => {
                  const selected = values.libraries.includes(library.id);
                  return (
                    <button
                      key={library.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        set(
                          "libraries",
                          selected ? values.libraries.filter((id) => id !== library.id) : [...values.libraries, library.id],
                        )
                      }
                      className={`k-ui inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 font-ui text-[13.5px] font-medium transition-colors ${
                        selected ? "border-ink bg-ink text-paper" : "border-rule text-ink-2 hover:border-ink hover:text-ink"
                      }`}
                    >
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: library.color }} />
                      {library.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <TextAreaField label="Résumé" rows={4} value={values.description} onChange={(event) => set("description", event.target.value)} />
          <TextField label="Tags" value={values.tags} onChange={(event) => set("tags", event.target.value)} hint="Séparés par des virgules." />
          <TextAreaField label="Note personnelle" rows={3} value={values.personalNote} onChange={(event) => set("personalNote", event.target.value)} />
          <button type="submit" className="sr-only">
            {props.submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
