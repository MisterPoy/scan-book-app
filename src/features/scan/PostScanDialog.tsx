import BookCover from "../../components/BookCover";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Kicker } from "../../components/ui/Display";
import type { UserLibrary } from "../../types/library";
import { yearOf } from "../../utils/searchQuery";

interface PostScanDialogProps {
  isbn: string;
  title?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  coverUrl?: string;
  onConfirm: () => void;
  onCancel: () => void;
  adding?: boolean;
  libraries: UserLibrary[];
  selectedLibraries: string[];
  onLibrarySelectionChange: (ids: string[]) => void;
}

/** Livre détecté par le scanner : vérifier, choisir où le ranger, ajouter. */
export default function PostScanDialog(props: PostScanDialogProps) {
  const title = props.title && props.title !== "Titre inconnu" ? props.title : null;
  const meta = [props.publisher, yearOf(props.publishedDate), props.pageCount ? `${props.pageCount} p.` : null].filter(Boolean).join(" · ");
  return (
    <Dialog
      open
      onClose={props.onCancel}
      title={title ? "Livre détecté" : "ISBN détecté"}
      description={title ? undefined : "Aucun catalogue ne connaît ce livre : vous pouvez l'ajouter et compléter sa fiche ensuite."}
      size="sm"
      busy={props.adding}
      footer={
        <>
          <Button variant="ghost" onClick={props.onCancel} disabled={props.adding}>
            Scanner un autre
          </Button>
          <Button loading={props.adding} loadingLabel="Ajout…" onClick={props.onConfirm}>
            Ajouter à ma collection
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <div className="grid grid-cols-[84px_1fr] items-start gap-4">
          <BookCover
            title={title ?? `ISBN ${props.isbn}`}
            authors={props.authors}
            isbn={props.isbn}
            customCoverUrl={props.coverUrl}
            className="w-[84px] rounded-[2px_5px_5px_2px] shadow-cover"
          />
          <div className="min-w-0">
            <p className="font-display text-[21px] leading-tight text-ink">{title ?? "Titre inconnu"}</p>
            {props.authors?.length ? <p className="mt-1 font-text text-[14.5px] text-ink-2">{props.authors.join(", ")}</p> : null}
            {meta && <p className="mt-1 font-ui text-xs text-ink-3">{meta}</p>}
            <p className="mt-1 font-ui text-xs text-ink-3">ISBN {props.isbn}</p>
          </div>
        </div>
        {props.description && (
          <p className="line-clamp-4 font-text text-[14.5px] leading-relaxed text-ink-2">{props.description}</p>
        )}
        {props.libraries.length > 0 && (
          <fieldset className="grid gap-2">
            <legend className="mb-2">
              <Kicker>Ranger dans</Kicker>
            </legend>
            <div className="flex flex-wrap gap-2">
              {props.libraries.map((library) => {
                const selected = props.selectedLibraries.includes(library.id);
                return (
                  <button
                    key={library.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      props.onLibrarySelectionChange(
                        selected ? props.selectedLibraries.filter((id) => id !== library.id) : [...props.selectedLibraries, library.id],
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
      </div>
    </Dialog>
  );
}
