import { BackgroundMotif, MotifLadder } from "../../illustrations/motifs";
import { useState } from "react";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Kicker, Notice } from "../../components/ui/Display";
import { TextField } from "../../components/ui/Field";
import { DownloadIcon } from "../../components/ui/icons";
import { usePWA } from "../../hooks/usePWA";
import { useTheme, type ThemePreference } from "../../theme/themeContext";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  displayName?: string | null;
  email?: string | null;
  onSignOut: () => Promise<void> | void;
  deleteConfirmation: string;
  onDeleteConfirmationChange: (value: string) => void;
  deleting: boolean;
  onDeleteAccount: () => void;
  /** Ouvre la fenêtre d'export de la collection. */
  onExport: () => void;
}

type View = "main" | "signout" | "delete";

const THEMES: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "Automatique" },
  { value: "light", label: "Clair" },
  { value: "dark", label: "Sombre" },
];

/** Réglages : apparence, compte (déconnexion confirmée, suppression), application. */
export default function SettingsDialog(props: SettingsDialogProps) {
  const [view, setView] = useState<View>("main");
  const [signingOut, setSigningOut] = useState(false);
  const { preference, setPreference } = useTheme();
  const { isInstallable, isInstalled, installPWA } = usePWA();

  const close = () => {
    setView("main");
    props.onDeleteConfirmationChange("");
    props.onClose();
  };

  if (view === "signout") {
    return (
      <Dialog
        open={props.open}
        onClose={() => setView("main")}
        title="Se déconnecter ?"
        description="Votre collection reste enregistrée ; vous la retrouverez en vous reconnectant."
        size="sm"
        busy={signingOut}
        footer={
          <>
            <Button variant="ghost" onClick={() => setView("main")} disabled={signingOut}>
              Annuler
            </Button>
            <Button
              loading={signingOut}
              onClick={async () => {
                setSigningOut(true);
                try {
                  await props.onSignOut();
                  close();
                } finally {
                  setSigningOut(false);
                }
              }}
            >
              Se déconnecter
            </Button>
          </>
        }
      />
    );
  }

  if (view === "delete") {
    return (
      <Dialog
        open={props.open}
        onClose={() => setView("main")}
        title="Supprimer votre compte ?"
        description="Vos livres, bibliothèques, couvertures, consentements et données de compte seront supprimés. Cette action est irréversible."
        size="sm"
        busy={props.deleting}
        footer={
          <>
            <Button variant="ghost" onClick={() => setView("main")} disabled={props.deleting}>
              Annuler
            </Button>
            <Button
              variant="danger"
              disabled={props.deleteConfirmation !== "SUPPRIMER"}
              loading={props.deleting}
              loadingLabel="Suppression…"
              onClick={props.onDeleteAccount}
            >
              Supprimer définitivement
            </Button>
          </>
        }
      >
        <TextField
          label={
            <>
              Saisissez <strong>SUPPRIMER</strong> pour confirmer
            </>
          }
          autoComplete="off"
          value={props.deleteConfirmation}
          onChange={(event) => props.onDeleteConfirmationChange(event.target.value.trim())}
        />
      </Dialog>
    );
  }

  return (
    <Dialog
      open={props.open}
      onClose={close}
      title="Réglages"
      size="sm"
      motif={
        <BackgroundMotif className="w-full">
          <MotifLadder />
        </BackgroundMotif>
      }
    >
      <div className="grid gap-7">
        <section className="grid gap-3" aria-labelledby="reglages-apparence">
          <Kicker>
            <span id="reglages-apparence">Apparence</span>
          </Kicker>
          <div role="radiogroup" aria-labelledby="reglages-apparence" className="grid grid-cols-3 rounded-[12px] border border-rule p-1">
            {THEMES.map((theme) => (
              <button
                key={theme.value}
                type="button"
                role="radio"
                aria-checked={preference === theme.value}
                onClick={() => setPreference(theme.value)}
                className={`k-ui min-h-11 rounded-[9px] font-ui text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  preference === theme.value ? "bg-ink text-paper" : "text-ink-2 hover:bg-ink/[0.07] hover:text-ink"
                }`}
              >
                {theme.label}
              </button>
            ))}
          </div>
          <p className="font-ui text-[13px] text-ink-3">« Automatique » suit le réglage de votre appareil.</p>
        </section>

        <section className="grid gap-3" aria-labelledby="reglages-compte">
          <Kicker>
            <span id="reglages-compte">Compte</span>
          </Kicker>
          <div className="rounded-[12px] border border-rule px-4 py-3">
            <p className="font-display text-[19px] leading-tight text-ink">{props.displayName || "Lecteur"}</p>
            {props.email && <p className="mt-0.5 font-ui text-[13px] text-ink-2">{props.email}</p>}
          </div>
          <Button variant="secondary" block onClick={() => setView("signout")}>
            Se déconnecter
          </Button>
        </section>

        {isInstallable && !isInstalled && (
          <section className="grid gap-3" aria-labelledby="reglages-app">
            <Kicker>
              <span id="reglages-app">Application</span>
            </Kicker>
            <Notice>Installez Kodeks sur votre écran d'accueil : il s'ouvre comme une application, même hors ligne.</Notice>
            <Button variant="secondary" block onClick={() => void installPWA()}>
              Installer l'application
            </Button>
          </section>
        )}

        <section className="grid gap-3 border-t border-rule pt-5" aria-labelledby="reglages-zone">
          <Kicker>
            <span id="reglages-zone">Vos données</span>
          </Kicker>
          <Button variant="secondary" block icon={<DownloadIcon />} onClick={props.onExport}>
            Exporter ma collection
          </Button>
          <div className="flex flex-wrap gap-x-2">
            <Button
              variant="link"
              size="sm"
              onClick={() => window.dispatchEvent(new Event("kodeks-open-consent-settings"))}
            >
              Mes choix de confidentialité
            </Button>
            <a href="/confidentialite" className="k-ui inline-flex min-h-11 items-center px-1 font-ui text-sm text-ink-2 underline underline-offset-4 hover:text-ink">
              Politique de confidentialité
            </a>
          </div>
          <Button variant="danger" block onClick={() => setView("delete")}>
            Supprimer mon compte
          </Button>
        </section>
      </div>
    </Dialog>
  );
}
