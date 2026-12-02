import type { Announcement } from "../types/announcement";
import { AnnouncementIcon } from "./announcementTone";
import { CloseIcon } from "./ui/icons";

interface AnnouncementBannerProps {
  announcement: Announcement;
  onDismiss: (id: string) => void;
}

/** Annonce en bandeau fin au-dessus de l'en-tête : visible mais discrète. */
export default function AnnouncementBanner({ announcement, onDismiss }: AnnouncementBannerProps) {
  const error = announcement.type === "error";
  const alarming = error || announcement.type === "warning";

  return (
    <div
      role={alarming ? "alert" : "status"}
      aria-live={alarming ? "assertive" : "polite"}
      aria-atomic="true"
      className={`k-ui border-b px-4 py-2 font-ui text-[13px] leading-snug ${
        error ? "border-danger/30 bg-danger/[0.07] text-danger" : "border-rule bg-info text-ink-2"
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-start gap-2.5">
        <AnnouncementIcon type={announcement.type} className={`mt-px size-[18px] shrink-0 ${error ? "" : "text-ink"}`} />
        <p className="min-w-0 flex-1">
          <strong className={`font-semibold ${error ? "" : "text-ink"}`}>{announcement.title}</strong>
          {announcement.message ? <span> · {announcement.message}</span> : null}
        </p>
        <button
          type="button"
          onClick={() => onDismiss(announcement.id)}
          aria-label={`Masquer l'annonce « ${announcement.title} »`}
          title="Masquer"
          className="-my-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-full transition-colors hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
        >
          <CloseIcon size={16} />
        </button>
      </div>
    </div>
  );
}
