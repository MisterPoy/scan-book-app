import type { Announcement } from "../types/announcement";
import { AnnouncementIcon } from "./announcementTone";
import Button from "./ui/Button";
import Dialog from "./ui/Dialog";

interface AnnouncementModalProps {
  announcement: Announcement | null;
  onClose: () => void;
}

/** Annonce importante affichée en fenêtre, une seule fois par session. */
export default function AnnouncementModal({ announcement, onClose }: AnnouncementModalProps) {
  const error = announcement?.type === "error";
  const published = announcement
    ? new Date(announcement.createdAt).toLocaleDateString("fr-FR", { year: "numeric", month: "long", day: "numeric" })
    : "";

  return (
    <Dialog
      open={Boolean(announcement)}
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-start gap-2.5">
          {announcement && (
            <AnnouncementIcon type={announcement.type} className={`mt-1 size-6 shrink-0 ${error ? "text-danger" : "text-ink"}`} />
          )}
          <span>{announcement?.title}</span>
        </span>
      }
      footer={<Button onClick={onClose}>Compris</Button>}
    >
      {announcement && (
        <div className="grid gap-4">
          <p className="whitespace-pre-line font-text text-[15.5px] leading-relaxed text-ink">{announcement.message}</p>
          <p className="font-ui text-xs text-ink-3">Publiée le {published}</p>
        </div>
      )}
    </Dialog>
  );
}
