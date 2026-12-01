import type { ReactNode } from "react";
import BookCover from "../../components/BookCover";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Notice, SeriesLabel } from "../../components/ui/Display";
import { ChevronRightIcon, ScanIcon } from "../../components/ui/icons";
import type { SearchBook } from "../../types/searchBook";
import { compactVolumes, type HaveItAnswer } from "../../utils/shelfChecks";

export type ScanMode = "single" | "batch" | "check";

const CHOICES: Array<{ mode: ScanMode; title: string; text: string; icon: ReactNode }> = [
  {
    mode: "single",
    title: "Ajouter un livre",
    text: "Scannez, vérifiez la fiche, ajoutez.",
    icon: <ScanIcon />,
  },
  {
    mode: "batch",
    title: "Ajouter plusieurs livres",
    text: "Scannez une pile d'affilée, puis validez en une fois.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    mode: "check",
    title: "Je l'ai déjà ?",
    text: "En librairie : savoir en un scan si vous l'avez, sans rien ajouter.",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
        <path d="M9.5 9.5a2.5 2.5 0 1 1 3.3 2.4c-.5.2-.8.6-.8 1.1v.5M12 16.5v.01" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      </svg>
    ),
  },
];

export function ScanChoiceDialog({ open, onClose, onChoose }: { open: boolean; onClose: () => void; onChoose: (mode: ScanMode) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Scanner" description="Que voulez-vous faire ?" size="sm">
      <ul className="border-t border-ink">
        {CHOICES.map((choice) => (
          <li key={choice.mode}>
            <button
              type="button"
              onClick={() => onChoose(choice.mode)}
              className="k-ui grid min-h-[72px] w-full grid-cols-[30px_1fr_18px] items-center gap-3 border-b border-rule px-1 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink [&_svg]:size-[24px]"
            >
              <span className="text-ink">{choice.icon}</span>
              <span>
                <span className="block font-display text-[19px] leading-tight text-ink">{choice.title}</span>
                <span className="mt-0.5 block font-text text-[13.5px] text-ink-2">{choice.text}</span>
              </span>
              <ChevronRightIcon size={18} className="text-ink-3" />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

interface HaveItDialogProps<T> {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  error: string | null;
  scanned: SearchBook | null;
  answer: HaveItAnswer<T & { isbn: string; title: string }> | null;
  onScanAgain: () => void;
  onOpenOwned: (isbn: string) => void;
  onAdd: () => void;
  onWish: () => void;
  wished: boolean;
}

/** Réponse du scan express : oui, série commencée, ou non. */
export function HaveItDialog<T>(props: HaveItDialogProps<T>) {
  const { answer, scanned } = props;
  const title = props.loading
    ? "Je cherche…"
    : props.error
      ? "Réponse impossible"
      : answer?.kind === "owned"
        ? "Oui, vous l'avez"
        : answer?.kind === "series"
          ? "Pas ce tome-là"
          : "Non, vous ne l'avez pas";

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={props.onClose}>
            Terminer
          </Button>
          <Button variant="secondary" icon={<ScanIcon />} onClick={props.onScanAgain}>
            Scanner un autre livre
          </Button>
        </>
      }
    >
      {props.loading ? (
        <p className="py-6 text-center font-ui text-sm text-ink-3" role="status">
          Vérification dans votre collection et les catalogues…
        </p>
      ) : props.error ? (
        <Notice tone="error">{props.error}</Notice>
      ) : (
        <div className="grid gap-4">
          {scanned && (
            <div className="grid grid-cols-[64px_1fr] items-center gap-3">
              <BookCover
                title={scanned.title}
                authors={scanned.authors}
                isbn={scanned.isbn}
                customCoverUrl={scanned.imageLinks?.thumbnail}
                className="w-16 rounded-[2px_4px_4px_2px] shadow-cover"
              />
              <div className="min-w-0">
                <p className="font-display text-[19px] leading-tight text-ink">{scanned.title}</p>
                <p className="truncate font-text text-[14px] text-ink-2">{scanned.authors?.join(", ")}</p>
                {(scanned.series || scanned.volume) && <SeriesLabel series={scanned.series} volume={scanned.volume} />}
              </div>
            </div>
          )}

          {answer?.kind === "owned" && (
            <div className="grid gap-3">
              <p className="font-text text-[15px] text-ink-2">Il est déjà dans votre collection : pas besoin de l'acheter.</p>
              <div>
                <Button variant="secondary" onClick={() => props.onOpenOwned(answer.book.isbn)}>
                  Voir la fiche
                </Button>
              </div>
            </div>
          )}

          {answer?.kind === "series" && (
            <p className="font-text text-[15px] text-ink-2">
              Vous avez la série <strong className="font-semibold text-ink">{answer.series}</strong>, tomes{" "}
              {compactVolumes(answer.ownedVolumes)}.
              {answer.missingBefore.length > 0 && (
                <>
                  {" "}
                  Il vous manque aussi {answer.missingBefore.length > 1 ? "les tomes" : "le tome"} {compactVolumes(answer.missingBefore)}.
                </>
              )}
            </p>
          )}

          {answer && answer.kind !== "owned" && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={props.onAdd} disabled={!scanned}>
                Je l'achète : l'ajouter
              </Button>
              <Button variant="secondary" onClick={props.onWish} disabled={!scanned || props.wished}>
                {props.wished ? "Dans vos envies" : "Mettre dans mes envies"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
