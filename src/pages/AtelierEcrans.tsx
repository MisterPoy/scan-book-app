import { useState } from "react";
import { Link } from "react-router";
import type { User } from "firebase/auth";
import AnnouncementBanner from "../components/AnnouncementBanner";
import AnnouncementManager from "../components/AnnouncementManager";
import AnnouncementModal from "../components/AnnouncementModal";
import BulkAddConfirmModal from "../components/BulkAddConfirmModal";
import ISBNScanner from "../components/ISBNScanner";
import ShelfImportModal from "../components/ShelfImportModal";
import Button from "../components/ui/Button";
import { Kicker, PageTitle } from "../components/ui/Display";
import type { Announcement } from "../types/announcement";
import type { UserLibrary } from "../types/library";

// Atelier (développement seulement) : écrans du scanner, des annonces et de l'administration.
const announcement = (type: Announcement["type"], title: string, message: string): Announcement => ({
  id: type,
  title,
  message,
  type,
  isActive: true,
  displayMode: "banner",
  priority: "medium",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

const SAMPLES = [
  announcement("info", "Nouveau", "La liste d'envies se partage maintenant par lien."),
  announcement("success", "C'est réglé", "La recherche par ISBN est de nouveau rapide."),
  announcement("warning", "Maintenance ce soir", "Kodeks sera indisponible de 22 h à 22 h 30."),
  announcement("error", "Incident en cours", "L'ajout de livres échoue pour certains comptes."),
];

const LIBRARIES: UserLibrary[] = [
  { id: "salon", name: "Salon", color: "#c2331a" } as UserLibrary,
  { id: "chambre", name: "Chambre", color: "#3b6e8f" } as UserLibrary,
];

const FAKE_USER = { uid: "atelier", getIdToken: async () => "" } as unknown as User;

export default function AtelierEcrans() {
  const [scanner, setScanner] = useState<"single" | "batch" | null>(null);
  const [modal, setModal] = useState<Announcement | null>(null);
  const [bulk, setBulk] = useState(false);
  const [libraries, setLibraries] = useState<UserLibrary[]>(LIBRARIES);
  const [manager, setManager] = useState(false);
  const [shelf, setShelf] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  return (
    <div className="min-h-screen bg-paper font-text text-ink">
      {SAMPLES.filter((item) => !dismissed.includes(item.id)).map((item) => (
        <AnnouncementBanner key={item.id} announcement={item} onDismiss={(id) => setDismissed((current) => [...current, id])} />
      ))}
      <main className="mx-auto grid max-w-3xl gap-8 px-4 py-8">
        <PageTitle kicker={<Link to="/atelier">← Atelier</Link>} title="Écrans refaits" />

        {scanner ? (
          <ISBNScanner mode={scanner} onClose={() => setScanner(null)} onDetected={() => undefined} onBulkScanComplete={() => setScanner(null)} />
        ) : (
          <section className="grid gap-3">
            <Kicker>Scanner</Kicker>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setScanner("single")}>
                Un livre
              </Button>
              <Button variant="secondary" onClick={() => setScanner("batch")}>
                Par lot
              </Button>
              <Button variant="secondary" onClick={() => setBulk(true)}>
                Ajout groupé
              </Button>
            </div>
          </section>
        )}

        <section className="grid gap-3">
          <Kicker>Annonces en fenêtre</Kicker>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((item) => (
              <Button key={item.id} variant="secondary" onClick={() => setModal(item)}>
                {item.title}
              </Button>
            ))}
          </div>
        </section>

        <section className="grid gap-3">
          <Kicker>Administration</Kicker>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setManager(true)}>
              Annonces
            </Button>
            <Button variant="secondary" onClick={() => setShelf(true)}>
              Photo d'étagère
            </Button>
          </div>
        </section>
      </main>

      <AnnouncementModal announcement={modal} onClose={() => setModal(null)} />
      <BulkAddConfirmModal
        isOpen={bulk}
        isbns={["9782070612758", "9782723442282", "9780000000002"]}
        userLibraries={libraries}
        onCreateLibrary={async (name) => {
          const id = `atelier-${Date.now()}`;
          setLibraries((list) => [...list, { id, name, color: "#1e2b45", icon: "BK", createdAt: "" }]);
          return id;
        }}
        onCancel={() => setBulk(false)}
        onConfirm={async () => setBulk(false)}
      />
      {manager && <AnnouncementManager isOpen onClose={() => setManager(false)} />}
      {shelf && (
        <ShelfImportModal
          isOpen
          user={FAKE_USER}
          existingBooks={[]}
          userLibraries={LIBRARIES}
          onClose={() => setShelf(false)}
          onConfirm={async () => setShelf(false)}
        />
      )}
    </div>
  );
}
