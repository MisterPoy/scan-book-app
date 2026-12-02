import type { ReactNode } from "react";
import Dialog from "../../components/ui/Dialog";
import { Kicker } from "../../components/ui/Display";
import { CameraIcon, ChevronRightIcon, DownloadIcon, GearIcon, LibraryIcon } from "../../components/ui/icons";

interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  libraryCount: number;
  wishCount: number;
  onWishlist: () => void;
  onLibraries: () => void;
  onSettings: () => void;
  onExport: () => void;
  loanCount: number;
  onLoans: () => void;
  onAdminShelf: () => void;
  onAdminAnnouncements: () => void;
  onAdminUsers: () => void;
}

function Item({ icon, label, detail, onClick }: { icon: ReactNode; label: string; detail?: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="k-ui grid min-h-14 w-full grid-cols-[28px_1fr_auto_18px] items-center gap-3 border-b border-rule px-1 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink [&_svg]:size-[22px]"
      >
        <span className="text-ink">{icon}</span>
        <span className="font-ui text-[15px] font-semibold text-ink">{label}</span>
        <span className="font-ui text-[13px] text-ink-3">{detail}</span>
        <ChevronRightIcon size={18} className="text-ink-3" />
      </button>
    </li>
  );
}

/** Onglet « Plus » : tout ce qui n'a pas sa place dans les onglets. */
export default function MoreSheet(props: MoreSheetProps) {
  const run = (action: () => void) => () => {
    props.onClose();
    // Laisser la fenêtre se fermer (et l'historique se remettre) avant d'ouvrir la suivante.
    window.setTimeout(action, 150);
  };
  return (
    <Dialog open={props.open} onClose={props.onClose} title="Plus" size="sm">
      <ul className="border-t border-ink">
        <Item
          icon={<LibraryIcon />}
          label="Bibliothèques"
          detail={props.libraryCount ? String(props.libraryCount) : undefined}
          onClick={run(props.onLibraries)}
        />
        <Item
          icon={
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
            </svg>
          }
          label="Liste d'envies"
          detail={props.wishCount ? String(props.wishCount) : undefined}
          onClick={run(props.onWishlist)}
        />
        <Item
          icon={
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7.5h10.5M4 7.5 7.5 4M4 7.5 7.5 11M20 16.5H9.5M20 16.5 16.5 13M20 16.5 16.5 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
          label="Mes prêts"
          detail={props.loanCount ? String(props.loanCount) : undefined}
          onClick={run(props.onLoans)}
        />
        <Item icon={<DownloadIcon />} label="Exporter ma collection" detail="CSV, PDF" onClick={run(props.onExport)} />
        <Item icon={<GearIcon />} label="Réglages" onClick={run(props.onSettings)} />
      </ul>
      {props.isAdmin && (
        <>
          <Kicker className="mt-7 block">Administration</Kicker>
          <ul className="mt-3 border-t border-ink">
            <Item icon={<CameraIcon />} label="Importer une étagère" onClick={run(props.onAdminShelf)} />
            <Item
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 10v4h3l6 4V6L7 10zM16.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
              }
              label="Annonces"
              onClick={run(props.onAdminAnnouncements)}
            />
            <Item
              icon={
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="9" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
                  <path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.6.6 2.6 2 3 4.2" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              }
              label="Utilisateurs"
              onClick={run(props.onAdminUsers)}
            />
          </ul>
        </>
      )}
      <p className="mt-6 flex flex-wrap gap-x-4 font-ui text-[13px] text-ink-3">
        <a href="/mentions-legales" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">
          Mentions légales
        </a>
        <a href="/confidentialite" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink">
          Confidentialité
        </a>
      </p>
    </Dialog>
  );
}
