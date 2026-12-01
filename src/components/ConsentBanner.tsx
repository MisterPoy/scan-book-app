import { useEffect, useState } from "react";
import {
  acceptAllConsents,
  rejectAllConsents,
  shouldShowConsentBanner,
} from "../services/consentManager";
import Button from "./ui/Button";

/**
 * Choix des mesures d'audience : compact (deux lignes), les deux réponses au
 * même niveau. Le stockage nécessaire au fonctionnement n'a pas besoin d'accord.
 */
export default function ConsentBanner() {
  const [isVisible, setIsVisible] = useState(shouldShowConsentBanner);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const openSettings = () => setIsVisible(true);
    window.addEventListener("kodeks-open-consent-settings", openSettings);
    return () => window.removeEventListener("kodeks-open-consent-settings", openSettings);
  }, []);

  if (!isVisible) return null;

  const saveChoice = async (acceptAnalytics: boolean) => {
    setIsSaving(true);
    try {
      if (acceptAnalytics) await acceptAllConsents();
      else await rejectAllConsents();
      setIsVisible(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <aside
      aria-label="Vos choix de confidentialité"
      className="fixed inset-x-3 bottom-3 z-[70] mx-auto flex max-w-2xl flex-col gap-2.5 rounded-[14px] border border-rule bg-surface p-3.5 shadow-raised sm:flex-row sm:items-center sm:gap-4"
    >
      <p className="flex-1 font-ui text-[13px] leading-snug text-ink-2">
        Mesures d'audience seulement avec votre accord.{" "}
        <a href="/confidentialite" className="font-semibold text-ink underline underline-offset-2">
          Confidentialité
        </a>
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="secondary" size="sm" disabled={isSaving} onClick={() => saveChoice(false)}>
          Refuser
        </Button>
        <Button variant="secondary" size="sm" disabled={isSaving} onClick={() => saveChoice(true)}>
          Accepter
        </Button>
      </div>
    </aside>
  );
}
