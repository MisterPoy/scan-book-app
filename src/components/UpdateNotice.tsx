import { useEffect, useState } from "react";

/**
 * Mise à jour de l'application.
 *
 * Le service worker (src/sw.ts) s'active dès qu'une nouvelle version est
 * publiée, mais la page ouverte garde l'ancien code jusqu'au rechargement.
 * On propose donc « Recharger » sans recharger d'office (un formulaire peut
 * être en cours). On cherche aussi une nouvelle version à chaque retour sur
 * l'app : une app installée sur téléphone reste souvent ouverte des jours.
 */
export default function UpdateNotice() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
    if (!sw) return;

    // Première installation : le service worker prend la main sans que le
    // code ait changé ; pas de message dans ce cas.
    let hadController = Boolean(sw.controller);
    const onControllerChange = () => {
      if (hadController) setReady(true);
      hadController = true;
    };
    const checkForUpdate = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      void sw.getRegistration().then((registration) => registration?.update()).catch(() => undefined);
    };

    sw.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", checkForUpdate);
    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);

  if (!ready) return null;

  return (
    <div
      role="status"
      className="k-ui pointer-events-auto flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full border border-rule bg-surface py-1.5 pl-4 pr-1.5 shadow-raised"
    >
      <span className="font-ui text-[13.5px] text-ink-2">Nouvelle version prête</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-9 items-center rounded-full bg-action px-3.5 font-ui text-[13px] font-semibold text-on-action transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Recharger
      </button>
    </div>
  );
}
