import { useEffect, useRef, useState } from "react";
import {
  coverSkin,
  forgetCover,
  isUsableIsbn,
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

/**
 * Couverture d'un livre. Tant qu'aucune image n'est confirmée, affiche une
 * couverture composée (titre et auteur), lisible et toujours centrée, avec un
 * fin indicateur pendant la recherche. L'image trouvée apparaît en fondu.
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
  const [src, setSrc] = useState<string | null>(customCoverUrl ?? null);
  const [status, setStatus] = useState<Status>(
    customCoverUrl ? "image" : isUsableIsbn(isbn) ? "searching" : "none",
  );
  const [loaded, setLoaded] = useState(false);

  // Ne chercher que les couvertures proches de l'écran.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || visible) return;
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
  }, [visible]);

  useEffect(() => {
    setLoaded(false);
    if (customCoverUrl) {
      setSrc(customCoverUrl);
      setStatus("image");
      return;
    }
    if (!isUsableIsbn(isbn)) {
      setSrc(null);
      setStatus("none");
      return;
    }
    setSrc(null);
    setStatus("searching");
    if (!visible) return;

    let cancelled = false;
    resolveCover(isbn).then((url) => {
      if (cancelled) return;
      setSrc(url);
      setStatus(url ? "image" : "none");
    });
    return () => {
      cancelled = true;
    };
  }, [customCoverUrl, isbn, visible]);

  const handleError = () => {
    setLoaded(false);
    if (src && src === customCoverUrl && isUsableIsbn(isbn)) {
      // L'image enregistrée ne répond plus : on cherche ailleurs.
      setSrc(null);
      setStatus("searching");
      resolveCover(isbn).then((url) => {
        setSrc(url);
        setStatus(url ? "image" : "none");
      });
      return;
    }
    if (isbn) forgetCover(isbn);
    setSrc(null);
    setStatus("none");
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
          src={src}
          alt={`Couverture de ${title}`}
          loading="lazy"
          decoding="async"
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth > 1 && image.naturalHeight > 1) setLoaded(true);
            else handleError();
          }}
          onError={handleError}
          className={`absolute inset-0 h-full w-full object-cover transition duration-500 ${
            loaded ? "opacity-100" : "opacity-0"
          } ${hoverZoom ? "motion-safe:group-hover:scale-[1.025]" : ""}`}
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
