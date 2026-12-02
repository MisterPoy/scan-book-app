import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import type { UserLibrary } from "../../types/library";
import type { OwnedBookData } from "./OwnedBook";

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  books: OwnedBookData[];
  libraries: UserLibrary[];
  onExportCsv: (libraryId?: string) => void;
  onExportPdf: (libraryId?: string) => void;
}

/**
 * Export de la collection (toute, ou une bibliothèque) en tableur ou en PDF.
 * Ouvert depuis la Collection, le menu Plus et les Réglages. La fenêtre se
 * ferme dès l'export lancé, pour que la confirmation soit visible.
 */
export default function ExportDialog({ open, onClose, books, libraries, onExportCsv, onExportPdf }: ExportDialogProps) {
  const scopes = [
    { id: undefined as string | undefined, name: "Toute la collection", count: books.length },
    ...libraries.map((library) => ({
      id: library.id as string | undefined,
      name: library.name,
      count: books.filter((book) => book.libraries?.includes(library.id)).length,
    })),
  ];

  const run = (action: (libraryId?: string) => void, libraryId?: string) => {
    onClose();
    action(libraryId);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Exporter"
      description="Un fichier pour garder une copie de vos livres, l'ouvrir dans un tableur ou l'imprimer."
      size="sm"
    >
      <div className="grid gap-5">
        {scopes.map((scope) => (
          <div key={scope.id ?? "tout"} className="grid gap-2 border-b border-rule pb-4 last:border-b-0">
            <p className="font-display text-[18px] leading-tight text-ink">
              {scope.name}
              <span className="ml-2 font-ui text-xs text-ink-3">
                {scope.count} livre{scope.count > 1 ? "s" : ""}
              </span>
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={!scope.count} onClick={() => run(onExportCsv, scope.id)}>
                Tableur (CSV)
              </Button>
              <Button variant="secondary" size="sm" disabled={!scope.count} onClick={() => run(onExportPdf, scope.id)}>
                PDF
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
