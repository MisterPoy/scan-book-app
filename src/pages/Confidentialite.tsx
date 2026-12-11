import { Notice } from "../components/ui/Display";
import LegalPage, { LegalList, LegalSection, LegalSubhead, TEXT_LINK } from "./LegalPage";

export default function Confidentialite() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      intro="Kodeks respecte votre vie privée et protège vos données personnelles conformément au RGPD."
      updated="2 décembre 2026"
    >
      <LegalSection title="Données collectées">
        <LegalSubhead>Lors de la création de votre compte</LegalSubhead>
        <LegalList>
          <li>Adresse e-mail</li>
          <li>Identifiant unique (UID) généré par Firebase</li>
          <li>Nom d'utilisateur (facultatif)</li>
        </LegalList>
        <LegalSubhead>Lors de l'utilisation de l'application</LegalSubhead>
        <LegalList>
          <li>Informations sur vos livres (titre, auteur, ISBN, couverture)</li>
          <li>Vos bibliothèques personnalisées et votre liste d'envies</li>
          <li>Notes personnelles sur les livres</li>
          <li>Statut de lecture et prêts que vous notez (prénom de l'emprunteur, date du prêt)</li>
          <li>Choix de consentement et informations techniques du navigateur associées</li>
        </LegalList>
        <Notice>
          Aucune donnée publicitaire ou de géolocalisation n'est collectée. Les statistiques d'audience Vercel restent
          désactivées tant que vous ne les acceptez pas.
        </Notice>
      </LegalSection>

      <LegalSection title="Finalité du traitement">
        <p>Vos données servent uniquement à :</p>
        <LegalList>
          <li>créer et gérer votre compte ;</li>
          <li>sauvegarder votre collection de livres de manière sécurisée ;</li>
          <li>synchroniser vos données entre vos appareils ;</li>
          <li>gérer vos bibliothèques et, si vous le choisissez, partager votre liste d'envies.</li>
        </LegalList>
        <p className="font-semibold text-ink">Aucun marketing, aucune revente de données, aucun profilage.</p>
      </LegalSection>

      <LegalSection title="Hébergement et sécurité">
        <p>
          <strong className="text-ink">Base de données :</strong> Firebase Firestore (Google Cloud Platform)
        </p>
        <p>
          <strong className="text-ink">Authentification :</strong> Firebase Authentication
        </p>
        <p>
          <strong className="text-ink">Site et statistiques facultatives :</strong> Vercel
        </p>
        <p>
          <strong className="text-ink">Fiches des livres :</strong> Bibliothèque nationale de France, Google Books et Open
          Library, via une fonction serveur Vercel authentifiée
        </p>
        <p>
          <strong className="text-ink">Analyse d'étagère réservée à l'administrateur :</strong> OpenAI, via une fonction
          serveur Vercel
        </p>
        <LegalSubhead>Mesures de sécurité</LegalSubhead>
        <LegalList>
          <li>Connexion chiffrée HTTPS</li>
          <li>Connexion par e-mail et mot de passe, ou par compte Google</li>
          <li>Règles de sécurité Firestore : chaque compte n'accède qu'à ses propres données</li>
          <li>
            Rien n'est public, sauf la liste d'envies que vous décidez de partager : elle est lisible par toute personne qui
            a le lien, jusqu'à ce que vous choisissiez « Ne plus partager »
          </li>
        </LegalList>
        <p className="font-ui text-sm text-ink-3">
          Firebase est certifié conforme aux normes ISO 27001, SOC 2/3 et respecte le RGPD.
        </p>
      </LegalSection>

      <LegalSection title="Vos droits RGPD">
        <p>Conformément au Règlement général sur la protection des données (RGPD), vous disposez des droits suivants :</p>
        <LegalSubhead>Droit d'accès</LegalSubhead>
        <p>Vous pouvez consulter toutes vos données depuis l'application.</p>
        <LegalSubhead>Droit de rectification</LegalSubhead>
        <p>Vous pouvez modifier vos informations à tout moment.</p>
        <LegalSubhead>Droit à l'effacement (droit à l'oubli)</LegalSubhead>
        <p>
          Vous pouvez supprimer définitivement votre compte et toutes vos données depuis les réglages de l'application.{" "}
          <strong className="text-ink">Cette action est irréversible.</strong>
        </p>
        <LegalSubhead>Droit à la portabilité</LegalSubhead>
        <p>Vous pouvez exporter votre collection au format CSV depuis l'application.</p>
      </LegalSection>

      <LegalSection title="Durée de conservation">
        <p>Vos données sont conservées tant que votre compte est actif.</p>
        <p>
          Lorsque vous confirmez la suppression dans l'application, Kodeks demande immédiatement la suppression de votre
          compte, de ses livres, bibliothèques, couvertures, consentements et données historiques associées.
        </p>
        <p>Les sauvegardes techniques des sous-traitants peuvent suivre leurs propres délais de rotation documentés.</p>
      </LegalSection>

      <LegalSection title="Partage avec des tiers">
        <p className="font-semibold text-ink">
          Vos données personnelles ne sont jamais partagées avec des tiers à des fins commerciales.
        </p>
        <p>Les seules données transmises sont :</p>
        <LegalList>
          <li>
            les critères de recherche bibliographique, transmis par Vercel à la BnF, Google Books et Open Library sans votre
            jeton Firebase ni votre identité. La recherche des séries transmet de la même façon l'ISBN, le titre et
            l'auteur des livres concernés à la BnF et à Wikidata. Le chargement d'une couverture depuis le service retenu reste une requête web
            directe et lui transmet donc les informations techniques habituelles, notamment l'adresse IP ;
          </li>
          <li>
            les photos d'étagère, quand l'administrateur lance volontairement un import : recompressées sans métadonnées
            puis transmises à OpenAI par une fonction Vercel protégée. Elles servent uniquement à extraire une liste de
            livres, ne sont pas enregistrées dans Firestore et les réponses ne sont pas conservées par Kodeks ;
          </li>
          <li>les données nécessaires à la base, à l'authentification (Firebase) et à l'hébergement du site (Vercel).</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="Cookies et traceurs">
        <p>Kodeks utilise du stockage local et les mécanismes nécessaires au fonctionnement :</p>
        <LegalList>
          <li>cookies d'authentification Firebase (session) ;</li>
          <li>stockage local pour le cache de l'application (fonctionnement hors ligne).</li>
        </LegalList>
        <p>
          Les statistiques d'audience facultatives ne sont activées qu'après votre choix explicite, modifiable à tout moment
          avec « Gérer mes choix » en bas de page.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Pour toute question concernant vos données personnelles :{" "}
          <a href="mailto:gregory.poupaux@hotmail.fr" className={TEXT_LINK}>
            gregory.poupaux@hotmail.fr
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Modifications de cette politique">
        <p>Cette politique peut être modifiée à tout moment.</p>
        <p>En cas de modification importante, vous serez informé par e-mail ou par une annonce dans l'application.</p>
      </LegalSection>
    </LegalPage>
  );
}
