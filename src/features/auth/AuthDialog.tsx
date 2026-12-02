import { BackgroundMotif, MotifTypewriter } from "../../illustrations/motifs";
import { useRef, useState, type FormEvent } from "react";
import { signInWithPopup, signInWithRedirect, type User } from "firebase/auth";
import { auth, loginWithEmail, provider, registerWithEmail, resetPassword } from "../../firebase";
import Button from "../../components/ui/Button";
import Dialog from "../../components/ui/Dialog";
import { Notice } from "../../components/ui/Display";
import { TextField } from "../../components/ui/Field";
import { focusFirstInvalid } from "../../utils/forms";

type Mode = "register" | "login" | "reset";

export interface AuthContext {
  /** Titre du livre que le visiteur voulait ajouter. */
  bookTitle?: string;
  /** Le visiteur préparait un ajout à la main. */
  manualAdd?: boolean;
}

interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  onLogin: (user: User) => void;
  context?: AuthContext | null;
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Adresse officielle : la seule où la connexion Google est autorisée (avec localhost). */
const OFFICIAL_URL = "https://scan-book-app.vercel.app";

const isMobileDevice = () =>
  /Android|iPhone|iPad|iPod|BlackBerry|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent) || window.innerWidth <= 768;

/**
 * Connexion et création de compte. Quand elle arrive au moment d'ajouter un
 * livre, elle le rappelle et propose d'abord la création de compte.
 */
export default function AuthDialog({ open, onClose, onLogin, context }: AuthDialogProps) {
  const inContext = Boolean(context?.bookTitle || context?.manualAdd);
  const [mode, setMode] = useState<Mode>(inContext ? "register" : "login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [wrongAddress, setWrongAddress] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
    setResetSent(false);
  };

  const handleGoogle = async () => {
    setFormError(null);
    setWrongAddress(false);
    try {
      const result = await signInWithPopup(auth, provider);
      onLogin(result.user);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (
        isMobileDevice() ||
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        // Sur téléphone, Google ouvre sa page puis revient : le livre en
        // attente est gardé et ajouté au retour.
        await signInWithRedirect(auth, provider);
        return;
      }
      console.error("Erreur de connexion Google :", error);
      if (code === "auth/unauthorized-domain") {
        // Adresse d'une version précise (lien pris sur Vercel) : Google n'y est
        // pas autorisé. On renvoie vers l'adresse officielle.
        setFormError("La connexion Google ne fonctionne que sur l'adresse officielle de Kodeks.");
        setWrongAddress(true);
        return;
      }
      setFormError(`La connexion avec Google n'a pas abouti. Réessayez.${code ? ` (code : ${code})` : ""}`);
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (mode === "register" && !displayName.trim()) next.displayName = "Choisissez un nom d'utilisateur.";
    if (!email.trim()) next.email = "Indiquez votre adresse e-mail.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "Cette adresse e-mail ne semble pas valide.";
    if (mode !== "reset") {
      if (!password) next.password = "Indiquez votre mot de passe.";
      else if (mode === "register" && password.length < 8) next.password = "8 caractères au minimum.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setDisplayName((value) => value.trim());
    setEmail((value) => value.trim());
    if (!validate()) return;
    setLoading(true);
    try {
      if (mode === "reset") {
        await resetPassword(email.trim());
        setResetSent(true);
      } else {
        const result =
          mode === "register"
            ? await registerWithEmail(email.trim(), password, displayName.trim())
            : await loginWithEmail(email.trim(), password);
        onLogin(result.user);
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "La connexion n'a pas abouti.");
    } finally {
      setLoading(false);
    }
  };

  const title =
    mode === "reset" ? (
      "Mot de passe oublié"
    ) : context?.bookTitle ? (
      <>
        Ajoutez <em className="not-italic text-accent-ink">{context.bookTitle}</em> à votre collection
      </>
    ) : context?.manualAdd ? (
      "Enregistrez votre livre"
    ) : mode === "register" ? (
      "Créer un compte"
    ) : (
      "Se connecter"
    );

  const description =
    mode === "reset"
      ? "Recevez par e-mail un lien pour choisir un nouveau mot de passe."
      : inContext
        ? `${mode === "register" ? "Créez votre compte gratuit" : "Connectez-vous"} : ${
            context?.bookTitle ? "le livre sera ajouté juste après." : "votre saisie est gardée."
          }`
        : "Gratuit, sans publicité. Vos livres restent à vous.";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      busy={loading}
      motif={
        <BackgroundMotif className="w-full">
          <MotifTypewriter />
        </BackgroundMotif>
      }
    >
      {mode !== "reset" && (
        <>
          <button
            type="button"
            onClick={handleGoogle}
            // Couleurs imposées par la charte Google, identiques dans les deux thèmes.
            style={{ backgroundColor: "#ffffff", color: "#1f1f1f" }}
            className="k-ui inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[10px] border border-[#747775] bg-white font-ui text-[15px] font-medium text-[#1f1f1f] transition-colors hover:bg-[#f2f2f2] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ink"
          >
            <GoogleLogo />
            Continuer avec Google
          </button>
          <div className="my-4 flex items-center gap-3 font-ui text-xs text-ink-3 before:flex-1 before:border-t before:border-rule after:flex-1 after:border-t after:border-rule">
            ou avec votre e-mail
          </div>
        </>
      )}

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="grid gap-4">
        {mode === "register" && (
          <TextField
            label="Nom d'utilisateur"
            autoComplete="nickname"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            error={errors.displayName}
            required
          />
        )}
        <TextField
          label="Adresse e-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={errors.email}
          required
        />
        {mode !== "reset" && (
          <TextField
            label="Mot de passe"
            type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
            hint={mode === "register" ? "8 caractères au minimum." : undefined}
            required
          />
        )}
        {formError && <Notice tone="error">{formError}</Notice>}
        {wrongAddress && (
          <a
            href={OFFICIAL_URL}
            className="k-ui inline-flex min-h-11 items-center justify-center rounded-[10px] bg-action px-4 font-ui text-[15px] font-semibold text-on-action transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Ouvrir Kodeks à la bonne adresse
          </a>
        )}
        {resetSent && <Notice>E-mail envoyé : ouvrez le lien reçu pour choisir un nouveau mot de passe.</Notice>}
        <Button type="submit" block loading={loading}>
          {mode === "reset"
            ? "Envoyer le lien"
            : mode === "register"
              ? context?.bookTitle
                ? "Créer mon compte et ajouter"
                : "Créer mon compte"
              : context?.bookTitle
                ? "Me connecter et ajouter"
                : "Me connecter"}
        </Button>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4">
        {mode === "reset" ? (
          <Button variant="link" onClick={() => switchMode("login")}>
            Retour à la connexion
          </Button>
        ) : (
          <>
            <Button variant="link" onClick={() => switchMode(mode === "register" ? "login" : "register")}>
              {mode === "register" ? "J'ai déjà un compte" : "Créer un compte"}
            </Button>
            {mode === "login" && (
              <Button variant="link" onClick={() => switchMode("reset")}>
                Mot de passe oublié
              </Button>
            )}
          </>
        )}
      </div>

      <p className="mt-3 text-center font-ui text-xs text-ink-3">
        En continuant, vous acceptez les{" "}
        <a href="/mentions-legales" target="_blank" rel="noopener" className="text-ink-2 underline">
          mentions légales
        </a>{" "}
        et la{" "}
        <a href="/confidentialite" target="_blank" rel="noopener" className="text-ink-2 underline">
          politique de confidentialité
        </a>
        .
      </p>
    </Dialog>
  );
}
