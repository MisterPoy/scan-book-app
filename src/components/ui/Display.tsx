import type { ReactNode } from "react";
import type { ReadingStatus } from "../BookMetadata";
import { simplifyStatus, type SimpleStatus } from "../../utils/readingStatus";

/** Petit repère en capitales espacées (« EN COURS DE LECTURE »). */
export function Kicker({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={`font-ui text-[11px] font-semibold uppercase leading-none tracking-[0.12em] text-ink-3 ${className}`}>
      {children}
    </span>
  );
}

/** Titre de page avec repère au-dessus et filet en dessous, comme un chapitre. */
export function PageTitle({ kicker, title, aside }: { kicker?: ReactNode; title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="min-w-0">
        {kicker && <Kicker>{kicker}</Kicker>}
        <h1 className="mt-2 font-display text-[2.5rem] leading-none tracking-[-0.02em] text-ink">{title}</h1>
      </div>
      {aside}
    </div>
  );
}

/** État vide utile : explique et propose la suite, jamais un écran blanc. */
export function EmptyState({
  title,
  children,
  action,
  icon,
  illustration,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  /** Scène de src/illustrations (une par situation de page vide). */
  illustration?: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-md justify-items-center gap-3 px-4 py-12 text-center">
      {illustration && <div className="mb-1 flex w-full justify-center">{illustration}</div>}
      {icon && <div className="text-ink-3 [&_svg]:size-10">{icon}</div>}
      <h2 className="font-display text-[1.6rem] leading-tight text-ink">{title}</h2>
      {children && <p className="font-text text-[15px] leading-relaxed text-ink-2">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

const STATUS: Record<SimpleStatus, { label: string; className: string; icon: ReactNode }> = {
  a_lire: {
    label: "À lire",
    className: "border-rule text-ink-2",
    icon: <path d="M7 4h10v16l-5-4-5 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  },
  en_cours: {
    label: "En cours",
    className: "border-ink/40 bg-select text-ink",
    icon: (
      <path
        d="M3 6.5c3-1.5 6-1.5 9 0V19c-3-1.5-6-1.5-9 0zM21 6.5c-3-1.5-6-1.5-9 0V19c3-1.5 6-1.5 9 0z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    ),
  },
  lu: {
    label: "Lu",
    className: "border-transparent bg-ink text-paper",
    icon: <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />,
  },
  abandonne: {
    label: "Abandonné",
    className: "border-transparent bg-ink/[0.06] text-ink-3 line-through decoration-1",
    icon: null,
  },
};

export function StatusTag({ status, isRead }: { status?: ReadingStatus; isRead?: boolean }) {
  const simple = simplifyStatus(status, isRead);
  const { label, className, icon } = STATUS[simple];
  return (
    <span className={`inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 font-ui text-xs font-semibold ${className}`}>
      {icon && (
        <svg viewBox="0 0 24 24" className="size-[13px]" aria-hidden="true">
          {icon}
        </svg>
      )}
      {label}
    </span>
  );
}

/** « One Piece tome 100 » : numéro en italique, comme dans les catalogues d'éditeur. */
export function SeriesLabel({ series, volume }: { series?: string; volume?: string | number }) {
  if (!series && !volume) return null;
  return (
    <span className="inline-flex items-baseline gap-1.5 font-ui text-[13px] text-ink-2">
      {series}
      {volume !== undefined && volume !== "" && (
        <span className="font-text text-[17px] italic text-accent-ink">tome {volume}</span>
      )}
    </span>
  );
}

/**
 * Message en ligne. « info » est neutre (limite atteinte, conseil) : ce n'est
 * pas une faute de l'utilisateur. « error » est le seul cas où le rouge dit
 * « attention », toujours avec son icône.
 */
export function Notice({ tone = "info", children }: { tone?: "info" | "error"; children: ReactNode }) {
  const error = tone === "error";
  return (
    <div
      role={error ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 font-ui text-[13px] leading-snug ${
        error ? "border-danger/40 bg-danger/[0.07] text-danger" : "border-rule bg-info text-ink-2"
      }`}
    >
      <svg viewBox="0 0 24 24" className={`mt-px size-[18px] shrink-0 ${error ? "" : "text-ink"}`} aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.75" />
        {error ? (
          <path d="M12 7.5v5.5M12 16.5v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path d="M12 11v6M12 7.5v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
      <span>{children}</span>
    </div>
  );
}
