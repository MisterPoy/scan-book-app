import type { Announcement } from "../types/announcement";

type AnnouncementType = Announcement["type"];

/** Icône d'annonce : seules les vraies erreurs sont rouges ; le reste reste neutre, distingué par l'icône. */
export function AnnouncementIcon({ type, className = "" }: { type: AnnouncementType; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {type === "warning" ? (
        <path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.01" />
      ) : (
        <>
          <circle cx="12" cy="12" r="9" />
          {type === "success" && <path d="m8 12.5 2.8 2.8L16.5 9.5" strokeWidth="2" />}
          {type === "error" && <path d="M12 7.5v5.5M12 16.5v.01" strokeWidth="2" />}
          {type === "info" && <path d="M12 11v6M12 7.5v.01" strokeWidth="2" />}
        </>
      )}
    </svg>
  );
}
