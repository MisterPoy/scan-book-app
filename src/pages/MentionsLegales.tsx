import LegalPage, { LegalSection, TEXT_LINK } from "./LegalPage";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

export default function MentionsLegales() {
  return (
    <LegalPage title="Mentions légales" intro="Informations légales sur Kodeks." updated="octobre 2025">
      <LegalSection title="Éditeur de l'application">
        <p>
          <strong className="text-ink">Nom de l'application :</strong> Kodeks
        </p>
        <p>
          <strong className="text-ink">Responsable de publication :</strong> GregDev
        </p>
        <p>
          <strong className="text-ink">Contact :</strong>{" "}
          <a href="mailto:gregory.poupaux@hotmail.fr" className={TEXT_LINK}>
            gregory.poupaux@hotmail.fr
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Hébergement">
        <p>
          <strong className="text-ink">Site :</strong> Vercel Inc., 340 S Lemon Ave #4133, Walnut, CA 91789, États-Unis
          ·{" "}
          <a href="https://vercel.com" {...EXTERNAL} className={TEXT_LINK}>
            vercel.com
          </a>
        </p>
        <p>
          <strong className="text-ink">Base de données :</strong> Firebase (Google LLC), 1600 Amphitheatre Parkway,
          Mountain View, CA 94043, États-Unis ·{" "}
          <a href="https://firebase.google.com" {...EXTERNAL} className={TEXT_LINK}>
            firebase.google.com
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Propriété intellectuelle">
        <p>
          L'ensemble du contenu de cette application (structure, textes, logos, icônes) est la propriété exclusive de son
          éditeur, sauf mention contraire.
        </p>
        <p>Toute reproduction, distribution ou utilisation sans autorisation préalable est interdite.</p>
        <p className="font-ui text-sm text-ink-3">
          Icônes : Phosphor Icons (licence MIT) ·{" "}
          <a href="https://phosphoricons.com" {...EXTERNAL} className={TEXT_LINK}>
            phosphoricons.com
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Données personnelles">
        <p>
          Pour en savoir plus sur la collecte et le traitement de vos données personnelles, consultez la{" "}
          <a href="/confidentialite" className={TEXT_LINK}>
            politique de confidentialité
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Limitation de responsabilité">
        <p>Kodeks est fourni « tel quel », sans garantie d'aucune sorte.</p>
        <p>
          L'éditeur ne peut être tenu responsable des dommages directs ou indirects résultant de l'utilisation de cette
          application.
        </p>
        <p>
          Les informations sur les livres peuvent provenir de la Bibliothèque nationale de France, de Google Books,
          d'Open Library et, pour les séries, de Wikidata. Elles peuvent contenir des erreurs ou être incomplètes.
        </p>
        <p>
          Les vignettes signalées « Couverture BnF » proviennent de la Bibliothèque nationale de France ; leur date de
          récupération est affichée avec la source.
        </p>
      </LegalSection>

      <LegalSection title="Loi applicable">
        <p>Les présentes mentions légales sont régies par le droit français.</p>
        <p>En cas de litige, les tribunaux français seront seuls compétents.</p>
      </LegalSection>
    </LegalPage>
  );
}
