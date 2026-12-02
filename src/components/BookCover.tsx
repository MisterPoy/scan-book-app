import { useEffect, useRef, useState } from "react";
import {
  coverSkin,
  forgetCover,
  isUsableIsbn,
  peekCover,
  resolveCover,
} from "../utils/coverResolver";

interface BookCoverProps {
  title: string;
  authors?: string[];
  isbn?: string;
  /** Image enregistrée avec le livre (personnalisée ou trouvée à l'ajout). */
  customCoverUrl?: string;
  /** Classes du cadre (taille, arrondis). Le cadre garde le format 2/3. */
  className?: string;
  /** Agrandissement léger au survol de la carte parente (`group`). */
  hoverZoom?: boolean;
}

type Status = "searching" | "image" | "none";

interface CoverState {
  src: string | null;
  status: Status;
}

/** Ce qu'on sait sans attendre : image enregistrée, mémoire de l'appareil, ou rien. */
function knownCover(customCoverUrl: string | undefined, isbn: string | undefined): CoverState {
  if (customCoverUrl) return { src: customCoverUrl, status: "image" };
  if (!isUsableIsbn(isbn)) return { src: null, status: "none" };
  const cached = peekCover(isbn);
  if (cached !== undefined) return { src: cached, status: cached ? "image" : "none" };
  return { src: null, status: "searching" };
}

/**
 * Couverture d'un livre. Une image déjà connue s'affiche tout de suite (sans
 * fondu si le téléphone l'a déjà). Sinon, couverture composée (titre et
 * auteur) avec un fin indicateur pendant la recherche, puis l'image en fondu.
 */
export default function BookCover({
  title,
  authors,
  isbn,
  customCoverUrl,
  className = "",
  hoverZoom = false,
}: BookCoverProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [cover, setCover] = useState<CoverState>(() => knownCover(customCoverUrl, isbn));
  // Adresse de l'image effectivement affichée, et si elle l'a été sans attendre.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [instantSrc, setInstantSrc] = useState<string | null>(null);
  const { src, status } = cover;
  const loaded = src !== null && loadedSrc === src;

  // Ne chercher que les couvertures proches de l'écran.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || visible || status !== "searching") return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, [visible, status]);

  useEffect(() => {
    const next = knownCover(customCoverUrl, isbn);
    setCover((previous) => (previous.src === next.src && previous.status === next.status ? previous : next));
    if (next.status !== "searching" || !visible || !isUsableIsbn(isbn)) return;

    let cancelled = false;
    resolveCover(isbn).then((url) => {
      if (!cancelled) setCover({ src: url, status: url ? "image" : "none" });
    });
    return () => {
      cancelled = true;
    };
  }, [customCoverUrl, isbn, visible]);

  const handleError = () => {
    if (src && src === customCoverUrl && isUsableIsbn(isbn)) {
      // L'image enregistrée ne répond plus : on cherche ailleurs.
      setCover({ src: null, status: "searching" });
      resolveCover(isbn).then((url) => setCover({ src: url, status: url ? "image" : "none" }));
      return;
    }
    if (isbn) forgetCover(isbn);
    setCover({ src: null, status: "none" });
  };

  const skin = coverSkin(title || "Sans titre");
  const author = authors?.filter(Boolean).join(", ");
  const busy = status === "searching" || (status === "image" && !loaded);

  return (
    <div
      ref={frameRef}
      className={`kodeks-cover relative aspect-[2/3] overflow-hidden ${className}`}
      aria-busy={busy || undefined}
    >
      <div
        className="kodeks-cover-composed"
        style={{ background: skin.background, color: skin.text }}
        aria-hidden={loaded || undefined}
      >
        {author && <span className="kodeks-cover-author">{author}</span>}
        <span className="kodeks-cover-rule" />
        <span className="kodeks-cover-title">{title || "Sans titre"}</span>
      </div>

      {src && (
        <img
          key={src}
          ref={(image) => {
            // Déjà sur le téléphone : affichée d'emblée, sans fondu.
            if (image?.complete && image.naturalWidth > 1 && image.naturalHeight > 1) {
              setInstantSrc(src);
              setLoadedSrc(src);
            }
          }}
          src={src}
          alt={`Couverture de ${title}`}
          loading="lazy"
          decoding="async"
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth > 1 && image.naturalHeight > 1) setLoadedSrc(src);
            else handleError();
          }}
          onError={handleError}
          className={`absolute inset-0 h-full w-full object-cover duration-300 ${
            instantSrc === src ? "transition-transform" : "transition-[opacity,transform]"
          } ${loaded ? "opacity-100" : "opacity-0"} ${hoverZoom ? "motion-safe:group-hover:scale-[1.025]" : ""}`}
        />
      )}

      {busy && (
        <span className="kodeks-cover-loading" role="status">
          <span className="sr-only">Recherche de la couverture…</span>
        </span>
      )}
    </div>
  );
}
