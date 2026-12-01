import { useState } from "react";
import Button from "../../components/ui/Button";
import { Kicker } from "../../components/ui/Display";
import { BooksIcon, ChevronRightIcon, ScanIcon } from "../../components/ui/icons";

const WELCOME_KEY = "kodeks-bienvenue-vue";

const WELCOME_STEPS = [
  { title: "Ajoutez", text: "Scannez le code-barres au dos d'un livre, ou cherchez-le par son titre." },
  { title: "Rangez", text: "Créez des bibliothèques (salon, mangas, à prêter…) et classez vos livres." },
  { title: "Suivez", text: "À lire, en cours, lu : votre collection se trie et se filtre en un geste." },
];

const EXAMPLES = ["Le Petit Prince", "One Piece", "Dune"];

const STEPS = [
  { title: "Trouver", text: "Les catalogues de la BnF, de Google Books et d'Open Library." },
  { title: "Ranger", text: "Vos bibliothèques, vos statuts de lecture, vos séries." },
  { title: "Retrouver", text: "Votre collection triée, filtrée et exportable." },
];

interface HomeIntroProps {
  signedIn: boolean;
  displayName?: string | null;
  disabled: boolean;
  onScan: () => void;
  onManualAdd: () => void;
  onExample: (query: string) => void;
  /** La barre de recherche, placée sous le titre. */
  search: React.ReactNode;
  collectionCount: number;
  onOpenCollection: () => void;
}

/** Accueil : ce que fait Kodeks, la recherche et les deux façons d'ajouter. */
export default function HomeIntro({
  signedIn,
  displayName,
  disabled,
  onScan,
  onManualAdd,
  onExample,
  search,
  collectionCount,
  onOpenCollection,
}: HomeIntroProps) {
  const [welcomeSeen, setWelcomeSeen] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) === "1";
    } catch {
      return false;
    }
  });
  const dismissWelcome = () => {
    setWelcomeSeen(true);
    try {
      localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // Sans stockage, le mot de bienvenue reviendra : sans gravité.
    }
  };

  return (
    <section className="mx-auto max-w-2xl pt-6 sm:pt-12" aria-labelledby="titre-accueil">
      <Kicker>{signedIn ? `Bonjour${displayName ? `, ${displayName}` : ""}` : "Bibliothèque personnelle · gratuite"}</Kicker>
      <h1 id="titre-accueil" className="mt-3 font-display text-[2.45rem] leading-[1.02] tracking-[-0.02em] text-ink sm:text-[3.4rem]">
        {signedIn ? "Quel livre ajoutez-vous ?" : "Tous vos livres, au même endroit."}
      </h1>
      {!signedIn && (
        <p className="mt-3 max-w-xl font-text text-[16px] leading-relaxed text-ink-2">
          Scannez un code-barres ou cherchez un titre : Kodeks retrouve la fiche, la couverture et la série. Sans
          publicité, vos données restent à vous.
        </p>
      )}

      <div className="mt-6">{search}</div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 font-ui text-xs text-ink-3">
        <span className="mr-0.5">Essayez :</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            disabled={disabled}
            onClick={() => onExample(example)}
            className="k-ui min-h-9 rounded-full border border-rule px-3 font-ui text-[13px] font-medium text-ink-2 transition-colors hover:border-ink hover:text-ink disabled:opacity-40"
          >
            {example}
          </button>
        ))}
      </div>

      <div className="mt-7 grid gap-1 sm:flex sm:items-center sm:gap-4">
        <Button icon={<ScanIcon />} onClick={onScan} disabled={disabled} className="sm:px-7" block>
          Scanner un livre
        </Button>
        <Button variant="link" onClick={onManualAdd} disabled={disabled} className="justify-self-center whitespace-nowrap">
          ou ajouter un livre à la main
        </Button>
      </div>

      {signedIn && collectionCount > 0 && (
        <button
          type="button"
          onClick={onOpenCollection}
          className="k-ui mt-10 grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 border-y border-ink py-4 text-left transition-colors hover:bg-select focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <BooksIcon size={26} />
          <span>
            <span className="block font-display text-[21px] leading-tight text-ink">Ma collection</span>
            <span className="font-ui text-[13px] text-ink-2">
              {collectionCount} livre{collectionCount > 1 ? "s" : ""}
            </span>
          </span>
          <ChevronRightIcon size={20} className="text-ink-3" />
        </button>
      )}

      {signedIn && collectionCount === 0 && !welcomeSeen && (
        <section className="mt-10 rounded-[14px] border border-rule bg-surface p-5" aria-labelledby="titre-bienvenue">
          <Kicker>Bienvenue</Kicker>
          <h2 id="titre-bienvenue" className="mt-2 font-display text-[1.7rem] leading-tight text-ink">
            Votre bibliothèque est prête.
          </h2>
          <ol className="mt-4 border-t border-ink">
            {WELCOME_STEPS.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[34px_1fr] gap-x-2 border-b border-rule py-3">
                <span className="font-text text-[20px] italic leading-none text-accent">{String(index + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block font-display text-[18px] leading-tight text-ink">{step.title}</span>
                  <span className="mt-0.5 block font-text text-[14px] text-ink-2">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" icon={<ScanIcon />} onClick={onScan} disabled={disabled}>
              Scanner mon premier livre
            </Button>
            <Button variant="ghost" onClick={dismissWelcome}>
              Compris
            </Button>
          </div>
        </section>
      )}

      {!signedIn && (
        <ol className="mt-10 border-t border-ink sm:grid sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => (
            <li key={step.title} className="grid grid-cols-[34px_1fr] gap-x-2 gap-y-1 border-b border-rule py-3.5 sm:block sm:border-b-0">
              <span className="font-text text-[22px] italic leading-none text-accent">{String(index + 1).padStart(2, "0")}</span>
              <span className="font-display text-[19px] leading-tight text-ink sm:mt-2 sm:block">{step.title}</span>
              <span className="col-start-2 font-text text-[14px] text-ink-2 sm:mt-1 sm:block">{step.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
