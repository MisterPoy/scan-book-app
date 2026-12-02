import { useEffect, useState } from "react";
import { ArrowUp } from "phosphor-react";

/** Bouton « Retour en haut », visible après 300 px de défilement. */
export default function ScrollToTop() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => setIsVisible(window.scrollY > 300);
    toggleVisibility();
    window.addEventListener("scroll", toggleVisibility, { passive: true });
    return () => window.removeEventListener("scroll", toggleVisibility);
  }, []);

  if (!isVisible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Retour en haut"
      title="Retour en haut de la page"
      className="k-ui pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink bg-surface text-ink shadow-raised transition-colors hover:bg-ink hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:scale-95"
    >
      <ArrowUp size={20} weight="bold" aria-hidden="true" />
    </button>
  );
}
