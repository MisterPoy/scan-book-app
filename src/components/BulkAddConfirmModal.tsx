import { useEffect, useState } from "react";
import { fetchMultipleBooks } from "../utils/bookApi";
import type { ScannedBook } from "../types/bulkAdd";
import type { UserLibrary } from "../types/library";
import LibraryChips from "../features/libraries/LibraryChips";
import BookCover from "./BookCover";
import Button, { IconButton, Spinner } from "./ui/Button";
import Dialog from "./ui/Dialog";
import { Kicker, Notice } from "./ui/Display";
import { TextAreaField } from "./ui/Field";
import { AlertIcon, TrashIcon } from "./ui/icons";

interface BulkAddConfirmModalProps {
  isbns: string[];
  onConfirm: (isbns: string[], personalNotes: Record<string, string>, libraries?: string[]) => Promise<void>;
  onCancel: () => void;
  isOpen: boolean;
  userLibraries?: UserLibrary[];
  /** Crée une bibliothèque sur le moment (renvoie son identifiant). */
  onCreateLibrary?: (name: string) => Promise<string | undefined>;
}

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

/** Après un scan par lot : relire la pile, annoter, ranger, puis tout ajouter. */
export default function BulkAddConfirmModal({ isbns, onConfirm, onCancel, isOpen, userLibraries = [], onCreateLibrary }: BulkAddConfirmModalProps) {
  const [books, setBooks] = useState<ScannedBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [personalNotes, setPersonalNotes] = useState<Record<string, string>>({});
  const [selectedIsbns, setSelectedIsbns] = useState<string[]>(isbns);
  const [selectedLibraries, setSelectedLibraries] = useState<string[]>([]);
  const [openNotes, setOpenNotes] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen || isbns.length === 0) return;
    let cancelled = false;
    setSelectedIsbns(isbns);
    setLoading(true);
    fetchMultipleBooks(isbns)
      .then((loaded) => {
        if (!cancelled) setBooks(loaded);
      })
      .catch((error) => console.error("Erreur chargement des livres:", error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isbns]);

  const handleRemoveBook = (isbn: string) => {
    setSelectedIsbns((current) => current.filter((id) => id !== isbn));
    setBooks((current) => current.filter((book) => book.isbn !== isbn));
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const notes = Object.fromEntries(
        Object.entries(personalNotes)
          .map(([isbn, note]) => [isbn, note.trim()])
          .filter(([, note]) => note),
      );
      await onConfirm(selectedIsbns, notes, selectedLibraries.length > 0 ? selectedLibraries : undefined);
    } catch (error) {
      console.error("Erreur lors de la confirmation:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const validBooks = books.filter((book) => selectedIsbns.includes(book.isbn));
  const notFound = validBooks.filter((book) => book.error).length;

  return (
    <Dialog
      open={isOpen}
      onClose={onCancel}
      title="Ajouter la pile"
      description={
        loading
          ? "Recherche des livres dans les catalogues…"
          : validBooks.length > 0
            ? `${plural(validBooks.length, "livre")} prêt${validBooks.length > 1 ? "s" : ""} à rejoindre votre collection.`
            : undefined
      }
      size="lg"
      busy={submitting}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={submitting}>
            Annuler
          </Button>
          <Button loading={submitting} loadingLabel="Ajout…" disabled={validBooks.length === 0 || loading} onClick={handleConfirm}>
            {validBooks.length > 0 ? `Ajouter ${plural(validBooks.length, "livre")}` : "Ajouter"}
          </Button>
        </>
      }
    >
      {loading ? (
        <div className="grid justify-items-center gap-3 py-10 text-ink-2" role="status">
          <Spinner />
          <p className="font-ui text-sm">Chargement des fiches…</p>
        </div>
      ) : validBooks.length === 0 ? (
        <p className="py-8 text-center font-text text-[15px] text-ink-2">Tous les livres ont été retirés de la pile.</p>
      ) : (
        <div className="grid gap-5">
          {notFound > 0 && (
            <Notice>
              {notFound > 1 ? `${notFound} livres sont inconnus` : "Un livre est inconnu"} des catalogues : ils seront ajoutés avec
              leur ISBN, vous pourrez compléter leur fiche ensuite.
            </Notice>
          )}

          <ul className="grid divide-y divide-rule border-y border-rule">
            {validBooks.map((book) => {
              const noteOpen = openNotes.includes(book.isbn) || Boolean(personalNotes[book.isbn]);
              return (
                <li key={book.isbn} className="grid grid-cols-[56px_1fr_auto] items-start gap-3 py-3">
                  <BookCover
                    title={book.title || `ISBN ${book.isbn}`}
                    authors={book.authors}
                    isbn={book.isbn}
                    customCoverUrl={book.thumbnail}
                    className="w-14 rounded-[2px_4px_4px_2px] shadow-cover"
                  />
                  <div className="min-w-0">
                    <p className="font-display text-[17px] leading-tight text-ink">{book.title || "Titre inconnu"}</p>
                    {book.authors?.length ? <p className="mt-0.5 font-text text-[14px] text-ink-2">{book.authors.join(", ")}</p> : null}
                    <p className="mt-0.5 font-ui text-xs text-ink-3">ISBN {book.isbn}</p>
                    {book.error && (
                      <p className="mt-1 flex items-center gap-1.5 font-ui text-xs text-ink-2">
                        <AlertIcon size={14} />
                        {book.error}
                      </p>
                    )}
                    {noteOpen ? (
                      <div className="mt-2">
                        <TextAreaField
                          label="Note personnelle"
                          rows={2}
                          placeholder="Où il est rangé, qui l'a offert…"
                          value={personalNotes[book.isbn] ?? ""}
                          onChange={(event) => setPersonalNotes((current) => ({ ...current, [book.isbn]: event.target.value }))}
                        />
                      </div>
                    ) : (
                      <Button variant="link" size="sm" onClick={() => setOpenNotes((current) => [...current, book.isbn])}>
                        Ajouter une note
                      </Button>
                    )}
                  </div>
                  <IconButton label={`Retirer ${book.title || book.isbn} de la pile`} onClick={() => handleRemoveBook(book.isbn)}>
                    <TrashIcon />
                  </IconButton>
                </li>
              );
            })}
          </ul>

          {(userLibraries.length > 0 || onCreateLibrary) && (
            <fieldset className="grid gap-2">
              <legend className="mb-2">
                <Kicker>Ranger toute la pile dans</Kicker>
              </legend>
              <LibraryChips
                libraries={userLibraries}
                selected={selectedLibraries}
                onChange={setSelectedLibraries}
                onCreate={onCreateLibrary}
              />
            </fieldset>
          )}
        </div>
      )}
    </Dialog>
  );
}
