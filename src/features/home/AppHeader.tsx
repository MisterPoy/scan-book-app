import { useEffect, useRef, useState, type ReactNode } from "react";
import { KodeksBrand } from "../../components/brand/KodeksLogo";
import Button, { IconButton } from "../../components/ui/Button";
import {
  BooksIcon,
  CameraIcon,
  CloudOffIcon,
  GearIcon,
  LibraryIcon,
  ShieldIcon,
} from "../../components/ui/icons";
import { useTheme } from "../../theme/themeContext";
import type { ThemePreference } from "../../theme/themeContext";

interface AppHeaderProps {
  onHome: () => void;
  isOffline: boolean;
  signedIn: boolean;
  isAdmin: boolean;
  collectionCount: number;
  libraryCount: number;
  wishCount: number;
  onOpenWishlist: () => void;
  onSignIn: () => void;
  onOpenCollection: () => void;
  onOpenLibraries: () => void;
  onOpenSettings: () => void;
  onAdminShelf: () => void;
  onAdminAnnouncements: () => void;
  onAdminUsers: () => void;
}

const THEME_ORDER: ThemePreference[] = ["system", "light", "dark"];
const THEME_LABEL: Record<ThemePreference, string> = { system: "automatique", light: "clair", dark: "sombre" };

function ThemeButton() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length];
  return (
    <IconButton
      label={`Thème ${THEME_LABEL[preference]} — passer en ${THEME_LABEL[next]}`}
      onClick={() => setPreference(next)}
    >
      {preference === "system" ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </svg>
      ) : resolvedTheme === "dark" ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      )}
    </IconButton>
  );
}

function NavButton({ label, count, onClick, children }: { label: string; count?: number; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      className="k-ui relative inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[10px] px-2.5 font-ui text-sm font-semibold text-ink transition-colors hover:bg-ink/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&_svg]:size-[22px]"
    >
      {children}
      <span className="sr-only lg:not-sr-only">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-ink px-1 text-center font-ui text-[10px] font-bold leading-[18px] text-paper tabular-nums lg:static lg:text-[11px]">
          {count}
        </span>
      )}
    </button>
  );
}

export default function AppHeader(props: AppHeaderProps) {
  const [adminOpen, setAdminOpen] = useState(false);
  const adminRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!adminOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !adminRef.current?.contains(event.target as Node)) {
        setAdminOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [adminOpen]);

  const adminItem = (label: string, icon: ReactNode, action: () => void) => (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        setAdminOpen(false);
        action();
      }}
      className="k-ui flex min-h-11 w-full items-center gap-3 rounded-[8px] px-3 text-left font-ui text-sm font-medium text-ink hover:bg-ink/[0.07] [&_svg]:size-5"
    >
      {icon}
      {label}
    </button>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        <button
          type="button"
          onClick={props.onHome}
          className="k-ui -ml-1 rounded-[10px] p-1 pr-2 transition-colors hover:bg-ink/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          aria-label="Kodeks, retour à l'accueil"
        >
          <KodeksBrand size={30} />
        </button>

        <nav aria-label="Menu principal" className="flex items-center gap-0.5">
          {props.isOffline && (
            <span className="mr-1 inline-flex items-center gap-1.5 rounded-full border border-rule px-2.5 py-1 font-ui text-xs font-semibold text-ink-2" role="status">
              <CloudOffIcon size={15} />
              <span className="sr-only sm:not-sr-only">Hors ligne</span>
            </span>
          )}
          {props.signedIn ? (
            // Sur téléphone, ces actions passent dans la barre d'onglets du bas.
            <div className="hidden items-center gap-0.5 md:flex">
              <NavButton label="Ma collection" count={props.collectionCount} onClick={props.onOpenCollection}>
                <BooksIcon />
              </NavButton>
              <NavButton label="Envies" count={props.wishCount} onClick={props.onOpenWishlist}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
                </svg>
              </NavButton>
              <NavButton label="Bibliothèques" count={props.libraryCount} onClick={props.onOpenLibraries}>
                <LibraryIcon />
              </NavButton>
              {props.isAdmin && (
                <div ref={adminRef} className="relative">
                  <NavButton label="Admin" onClick={() => setAdminOpen((value) => !value)}>
                    <ShieldIcon />
                  </NavButton>
                  {adminOpen && (
                    <div role="menu" className="absolute right-0 top-12 z-50 w-60 rounded-[12px] border border-rule bg-surface p-1.5 shadow-raised">
                      {adminItem("Importer une étagère", <CameraIcon />, props.onAdminShelf)}
                      {adminItem("Annonces", <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3l6 4V6L7 10zM16.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" /></svg>, props.onAdminAnnouncements)}
                      {adminItem("Utilisateurs", <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.75" /><path d="M3 19c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M16 5.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.6.6 2.6 2 3 4.2" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" /></svg>, props.onAdminUsers)}
                    </div>
                  )}
                </div>
              )}
              <ThemeButton />
              <NavButton label="Réglages" onClick={props.onOpenSettings}>
                <GearIcon />
              </NavButton>
            </div>
          ) : (
            <>
              <ThemeButton />
              <Button variant="secondary" size="sm" onClick={props.onSignIn} className="ml-1 !min-h-10 px-3.5">
                Se connecter
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
