import React from "react";
import Button from "./ui/Button";
import KodeksLogo from "./brand/KodeksLogo";
import { Illustration, SceneError } from "../illustrations/scenes";

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorInfo?: React.ErrorInfo;
}

const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i;
const RELOAD_KEY = "kodeks-reload-after-update";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

/**
 * Écran de secours si l'interface plante : explication simple, Réessayer
 * (sans recharger) ou Recharger la page. Vos livres ne sont pas touchés :
 * ils sont enregistrés dans votre compte.
 */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    // Après une mise à jour, la page ouverte peut réclamer un morceau de
    // l'ancienne version qui n'existe plus : on recharge une seule fois
    // (au plus une fois par minute) pour prendre la nouvelle version.
    if (CHUNK_ERROR.test(error.message)) {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
      if (Date.now() - last > 60_000) {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
        window.location.reload();
        return;
      }
    }
    this.setState({ error, errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="k-ui k-paper grid min-h-dvh place-items-center p-5 text-ink">
        <div className="w-full max-w-md rounded-2xl border border-rule bg-surface p-6 shadow-raised">
          <a href="/" className="inline-flex items-center gap-2.5 rounded-md" aria-label="Kodeks, accueil">
            <KodeksLogo size={32} />
            <span className="font-display text-xl">Kodeks</span>
          </a>
          <div className="mt-5 flex justify-center">
            <Illustration>
              <SceneError />
            </Illustration>
          </div>
          <div className="mt-4 flex items-start gap-3">
            <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-danger/10 text-danger" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="size-[18px]">
                <path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <h1 className="font-display text-[1.7rem] leading-tight">Un écran a planté</h1>
              <p className="mt-2 font-text text-[15px] leading-relaxed text-ink-2">
                Vos livres ne sont pas perdus : ils sont enregistrés dans votre compte. Réessayez, ou rechargez la page
                si le problème revient.
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => this.setState({ hasError: false })}>
              Réessayer
            </Button>
            <Button onClick={this.handleReload}>Recharger la page</Button>
          </div>
          {import.meta.env.DEV && this.state.error && (
            <details className="mt-6 font-ui text-sm">
              <summary className="font-semibold text-ink-2">Détails de l'erreur (développement)</summary>
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-info p-3 text-xs text-ink-2">
                {this.state.error.toString()}
                {this.state.errorInfo?.componentStack}
              </pre>
            </details>
          )}
        </div>
      </main>
    );
  }
}

export default ErrorBoundary;
