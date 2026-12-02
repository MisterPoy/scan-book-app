import type { ReactNode } from "react";
import { KodeksBrand } from "../components/brand/KodeksLogo";
import Footer from "../components/Footer";
import ScrollToTop from "../components/ScrollToTop";
import { Kicker } from "../components/ui/Display";
import { BackIcon } from "../components/ui/icons";

/** Lien de texte des pages d'information (souligné rouge, comme le pied de page). */
export const TEXT_LINK =
  "font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4 hover:decoration-ink";

/** Mise en page commune des pages légales : en-tête avec Retour, titre, sections. */
export default function LegalPage({
  title,
  intro,
  updated,
  children,
}: {
  title: string;
  intro: string;
  updated: string;
  children: ReactNode;
}) {
  const navigateBack = () => {
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  };

  return (
    <div className="k-ui min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-40 border-b border-rule bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
          <button
            type="button"
            onClick={navigateBack}
            className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 font-ui text-sm font-semibold text-ink-2 transition-colors hover:bg-select hover:text-ink"
          >
            <BackIcon className="size-5" />
            Retour
          </button>
          <a href="/" aria-label="Kodeks, retour à l'accueil" className="rounded-[10px] p-1">
            <KodeksBrand size={26} />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-6 pt-8 sm:pt-12">
        <Kicker>Informations</Kicker>
        <h1 className="mt-2 font-display text-[2.3rem] leading-[1.05] tracking-[-0.015em] sm:text-[2.9rem]">{title}</h1>
        <p className="mt-3 font-text text-[17px] text-ink-2">{intro}</p>

        <div className="mt-8 grid gap-8 border-t border-ink pt-8 font-text text-[16px] leading-relaxed text-ink-2">
          {children}
        </div>

        <p className="mt-10 border-t border-rule pt-5 font-ui text-[13px] text-ink-3">Dernière mise à jour : {updated}</p>
      </main>
      <Footer />
      {/* Place pour le bouton « Retour en haut » sous la dernière ligne */}
      <div aria-hidden="true" className="h-16" />
      <div className="pointer-events-none fixed bottom-5 right-4 z-30">
        <ScrollToTop />
      </div>
    </div>
  );
}

/** Section numérotée d'une page légale. */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h2 className="font-display text-[1.5rem] leading-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

/** Liste à puces sobre. */
export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="grid list-disc gap-1.5 pl-5 marker:text-ink-3">{children}</ul>;
}

/** Sous-titre court à l'intérieur d'une section. */
export function LegalSubhead({ children }: { children: ReactNode }) {
  return <h3 className="mt-1 font-ui text-[15px] font-semibold text-ink">{children}</h3>;
}
