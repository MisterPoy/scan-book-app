import { GithubLogo, Globe, InstagramLogo } from "phosphor-react";
import { KodeksBrand } from "./brand/KodeksLogo";

const SOCIAL_LINKS = [
  { name: "Instagram", url: "https://www.instagram.com/gregdevweb/", icon: InstagramLogo },
  { name: "GitHub", url: "https://github.com/MisterPoy", icon: GithubLogo },
  { name: "Portfolio", url: "https://misterpoy.github.io/GregDev-PortFolio/", icon: Globe },
];

const LINK =
  "k-ui inline-flex min-h-11 items-center rounded-[8px] px-2 font-ui text-[13px] text-ink-2 underline-offset-4 transition-colors hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** Pied de page : colophon sobre, cibles tactiles de 44 px. */
export default function Footer() {
  return (
    <footer className="mt-16 border-t border-ink bg-paper">
      <div className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:grid-cols-[1fr_auto] sm:items-start sm:px-6">
        <div className="grid gap-2">
          <KodeksBrand size={26} />
          <p className="font-text text-[14px] text-ink-2">
            Bibliothèque personnelle, gratuite et sans publicité. Conçue par{" "}
            <a
              href="https://misterpoy.github.io/GregDev-PortFolio/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-ink underline decoration-accent decoration-2 underline-offset-4"
            >
              GregDev
            </a>
            .
          </p>
        </div>
        <div className="flex gap-1 sm:justify-end">
          {SOCIAL_LINKS.map((link) => (
            <a
              key={link.name}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${link.name} (nouvel onglet)`}
              title={link.name}
              className="k-ui grid size-11 place-items-center rounded-[10px] text-ink-2 transition-colors hover:bg-ink/[0.07] hover:text-ink"
            >
              <link.icon size={20} />
            </a>
          ))}
        </div>
        <nav aria-label="Informations légales" className="-mx-2 flex flex-wrap items-center gap-x-1 border-t border-rule pt-3 sm:col-span-2">
          <a href="/mentions-legales" className={LINK}>
            Mentions légales
          </a>
          <a href="/confidentialite" className={LINK}>
            Confidentialité
          </a>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("kodeks-open-consent-settings"))}
            className={LINK}
          >
            Gérer mes choix
          </button>
          <span className="ml-auto px-2 font-ui text-xs text-ink-3">© {new Date().getFullYear()} Kodeks · version 1.0.1</span>
        </nav>
      </div>
    </footer>
  );
}
