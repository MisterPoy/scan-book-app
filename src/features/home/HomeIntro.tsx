import Button from "../../components/ui/Button";
import { Kicker } from "../../components/ui/Display";
import { ScanIcon } from "../../components/ui/icons";

const EXAMPLES = ["Le Petit Prince", "One Piece", "Dune"];

const STEPS = [
  { title: "Trouver", text: "Les catalogues de la BnF, de Google Books et d'Open Library." },
  { title: "Ranger", text: "Vos bibliothèques, vos statuts de lecture, vos séries." },
  { title: "Retrouver", text: "Tout votre fonds, même hors ligne, et en un coup d'œil." },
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
}

/** Accueil : ce que fait Kodeks, la recherche et les deux façons d'ajouter. */
export default function HomeIntro({ signedIn, displayName, disabled, onScan, onManualAdd, onExample, search }: HomeIntroProps) {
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
