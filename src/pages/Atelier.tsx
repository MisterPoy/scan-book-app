import { useState } from "react";
import { Link } from "react-router";
import BookCover from "../components/BookCover";
import { KodeksBrand } from "../components/brand/KodeksLogo";
import Button, { IconButton } from "../components/ui/Button";
import Dialog from "../components/ui/Dialog";
import { EmptyState, Kicker, Notice, PageTitle, SeriesLabel, StatusTag } from "../components/ui/Display";
import { TextField } from "../components/ui/Field";
import { useTheme } from "../theme/themeContext";
import BottomTabs, { type TabKey } from "../features/home/BottomTabs";
import MoreSheet from "../features/home/MoreSheet";
import SettingsDialog from "../features/settings/SettingsDialog";
import { HaveItDialog, ScanChoiceDialog } from "../features/scan/ScanDialogs";
import { haveIt } from "../utils/shelfChecks";
import BookFormDialog from "../features/books/BookFormDialog";
import LibrariesDialog from "../features/libraries/LibrariesDialog";
import { EMPTY_BOOK_FORM } from "../utils/bookForm";

/**
 * Atelier des composants (développement seulement, adresse /atelier) :
 * pour vérifier chaque brique de la refonte en clair et en sombre.
 */
export default function Atelier() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>("home");
  const [more, setMore] = useState(false);
  const [settings, setSettings] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [scanChoice, setScanChoice] = useState(false);
  const [check, setCheck] = useState(false);
  const [bookForm, setBookForm] = useState(false);
  const [formValues, setFormValues] = useState(EMPTY_BOOK_FORM);
  const [libs, setLibs] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { resolvedTheme, setPreference } = useTheme();

  return (
    <div className="k-paper min-h-dvh font-text text-ink">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-ink bg-paper/95 px-4 py-2 backdrop-blur">
        <Link to="/" className="rounded-[10px] p-1 hover:bg-ink/[0.06]" aria-label="Kodeks, accueil">
          <KodeksBrand />
        </Link>
        <Button variant="ghost" size="sm" onClick={() => setPreference(resolvedTheme === "dark" ? "light" : "dark")}>
          Thème : {resolvedTheme === "dark" ? "sombre" : "clair"}
        </Button>
      </header>

      <main className="mx-auto grid max-w-3xl gap-12 px-4 pb-28 pt-8">
        <PageTitle kicker="Phase 0 · développement" title="Atelier" />

        <section className="grid gap-4">
          <Kicker>Boutons</Kicker>
          <div className="flex flex-wrap items-center gap-3">
            <Button>Ajouter à ma collection</Button>
            <Button variant="secondary">Ajouter à la main</Button>
            <Button variant="link">Tout voir</Button>
            <Button variant="danger">Retirer</Button>
            <Button variant="ghost">Annuler</Button>
            <Button loading loadingLabel="Ajout…">Ajouter</Button>
            <Button disabled>Désactivé</Button>
            <IconButton label="Rechercher">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
                <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </IconButton>
          </div>
        </section>

        <section className="grid gap-4">
          <Kicker>Champ et erreur</Kicker>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setError(title.trim() ? null : "Indiquez au moins le titre du livre.");
            }}
          >
            <TextField
              label="Titre"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => setTitle((value) => value.trim())}
              error={error}
              hint="Les espaces au début et à la fin sont retirés."
            />
            <div>
              <Button type="submit" variant="secondary">
                Vérifier
              </Button>
            </div>
          </form>
        </section>

        <section className="grid gap-4">
          <Kicker>Messages</Kicker>
          <Notice>Limite de recherches atteinte : réessayez dans quelques minutes. Votre recherche est gardée.</Notice>
          <Notice tone="error">La recherche en ligne n'a pas abouti. Vérifiez votre connexion puis réessayez.</Notice>
        </section>

        <section className="grid gap-4">
          <Kicker>Statuts et séries</Kicker>
          <div className="flex flex-wrap items-center gap-2">
            <StatusTag status="a_lire" />
            <StatusTag status="en_cours" />
            <StatusTag status="lu" />
            <StatusTag status="abandonne" />
            <SeriesLabel series="One Piece" volume={100} />
          </div>
        </section>

        <section className="grid gap-4">
          <Kicker>Couvertures</Kicker>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
            <BookCover title="Le Petit Prince" authors={["Antoine de Saint-Exupéry"]} isbn="9782070612758" className="rounded-[3px_6px_6px_3px] shadow-cover" />
            <BookCover title="Ça - tome 1" authors={["Stephen King"]} isbn="9782253151340" className="rounded-[3px_6px_6px_3px] shadow-cover" />
            <BookCover title="Les Misérables" authors={["Victor Hugo"]} className="rounded-[3px_6px_6px_3px] shadow-cover" />
            <BookCover title="La Horde du Contrevent" authors={["Alain Damasio"]} className="rounded-[3px_6px_6px_3px] shadow-cover" />
            <BookCover title="Coffret Les cantos d'Hypérion" authors={["Dan Simmons"]} className="rounded-[3px_6px_6px_3px] shadow-cover" />
          </div>
        </section>

        <section className="grid gap-4">
          <Kicker>Fenêtre</Kicker>
          <div>
            <Button variant="secondary" onClick={() => setOpen(true)}>
              Ouvrir une fenêtre
            </Button>
          </div>
        </section>

        <section className="grid gap-4">
          <Kicker>Navigation d'un compte connecté</Kicker>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setMore(true)}>Ouvrir « Plus »</Button>
            <Button variant="secondary" onClick={() => setSettings(true)}>Ouvrir les réglages</Button>
            <Button variant="secondary" onClick={() => setScanChoice(true)}>Choix du scan</Button>
            <Button variant="secondary" onClick={() => setCheck(true)}>« Je l'ai déjà ? »</Button>
            <Button variant="secondary" onClick={() => setBookForm(true)}>Formulaire de livre</Button>
            <Button variant="secondary" onClick={() => setLibs(true)}>Bibliothèques</Button>
          </div>
        </section>

        <section className="rounded-2xl border border-rule bg-surface">
          <EmptyState
            title="Votre collection est vide"
            action={<Button>Scanner mon premier livre</Button>}
          >
            Scannez le code-barres d'un livre ou cherchez-le par son titre : il rejoindra votre bibliothèque.
          </EmptyState>
        </section>
      </main>

      <BottomTabs active={tab} collectionCount={93} onSelect={(next) => { setTab(next); if (next === "more") setMore(true); }} />
      <MoreSheet open={more} onClose={() => { setMore(false); setTab("home"); }} isAdmin libraryCount={4} wishCount={3} onWishlist={() => {}} onLibraries={() => {}} onSettings={() => setSettings(true)} onExport={() => {}} loanCount={2} onLoans={() => {}} onAdminShelf={() => {}} onAdminAnnouncements={() => {}} onAdminUsers={() => {}} />
      {settings && (
        <SettingsDialog open onClose={() => setSettings(false)} displayName="Greg" email="lecteur@exemple.fr" onSignOut={() => new Promise((resolve) => setTimeout(resolve, 600))} deleteConfirmation={confirmation} onDeleteConfirmationChange={setConfirmation} deleting={false} onDeleteAccount={() => {}} onExport={() => {}} />
      )}

      {bookForm && (
        <BookFormDialog open onClose={() => setBookForm(false)} title="Ajouter un livre à la main" values={formValues} onChange={setFormValues} onSubmit={() => setBookForm(false)} submitLabel="Ajouter à ma collection" genres={["Roman", "Manga"]} libraries={[{ id: "salon", name: "Salon", color: "#1f3a33", icon: "BK", createdAt: "" }]} />
      )}
      <LibrariesDialog isOpen={libs} onClose={() => setLibs(false)} libraries={[{ id: "salon", name: "Salon", color: "#1f3a33", icon: "BK", createdAt: "" }, { id: "mangas", name: "Mangas", color: "#c2331a", icon: "ST", createdAt: "", description: "Étagère du bureau" }]} bookCounts={{ salon: 12, mangas: 34 }} onCreateLibrary={async () => "x"} onUpdateLibrary={async () => {}} onDeleteLibrary={async () => {}} />
      <ScanChoiceDialog open={scanChoice} onClose={() => setScanChoice(false)} onChoose={() => setScanChoice(false)} />
      <HaveItDialog
        open={check}
        onClose={() => setCheck(false)}
        loading={false}
        error={null}
        scanned={{ isbn: "x", title: "One Piece", authors: ["Eiichirō Oda"], series: "One Piece", volume: "6" }}
        answer={haveIt("x", [
          { isbn: "a", title: "One Piece", series: "One Piece", volume: "1" },
          { isbn: "b", title: "One Piece", series: "One Piece", volume: "2" },
          { isbn: "c", title: "One Piece", series: "One Piece", volume: "4" },
        ], { series: "One Piece", volume: "6" })}
        wished={false}
        onScanAgain={() => {}}
        onOpenOwned={() => {}}
        onAdd={() => {}}
        onWish={() => {}}
      />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Retirer ce livre ?"
        description="Le Petit Prince quittera votre collection. Vous pourrez l'ajouter de nouveau plus tard."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button variant="danger" onClick={() => setOpen(false)}>
              Retirer
            </Button>
          </>
        }
      />
    </div>
  );
}
