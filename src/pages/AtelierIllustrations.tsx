import { useState } from "react";
import { Kicker } from "../components/ui/Display";
import { useTheme } from "../theme/themeContext";
import { MOTIFS, SCENES } from "../illustrations/catalog";
import { BackgroundMotif } from "../illustrations/motifs";
import { Illustration } from "../illustrations/scenes";

/**
 * Atelier (développement seulement) : la bibliothèque d'illustrations.
 * Scènes des pages vides et motifs de fond, en clair et en sombre ; les
 * motifs se voient en couleurs pleines ou estompés comme dans l'app.
 */
export default function AtelierIllustrations() {
  const { resolvedTheme, setPreference } = useTheme();
  const [faded, setFaded] = useState(false);

  return (
    <div className="k-paper min-h-dvh px-4 pb-20 font-text text-ink">
      <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-ink bg-paper/95 px-4 py-3 backdrop-blur">
        <h1 className="font-display text-2xl">Illustrations</h1>
        <div className="flex gap-2 font-ui text-sm">
          <button type="button" className="k-ui rounded-full border border-rule px-3 py-1.5" onClick={() => setPreference(resolvedTheme === "dark" ? "light" : "dark")}>
            {resolvedTheme === "dark" ? "Clair" : "Sombre"}
          </button>
          <button type="button" className="k-ui rounded-full border border-rule px-3 py-1.5" aria-pressed={faded} onClick={() => setFaded((value) => !value)}>
            {faded ? "Couleurs pleines" : "Estompés comme dans l'app"}
          </button>
        </div>
      </header>

      <section className="mx-auto mt-8 max-w-5xl" aria-labelledby="titre-scenes">
        <Kicker>src/illustrations/scenes.tsx</Kicker>
        <h2 id="titre-scenes" className="mt-2 font-display text-3xl">Scènes des pages vides</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SCENES.map(({ id, label, use, Component }) => (
            <li key={id} className="grid justify-items-center gap-2 rounded-2xl border border-rule bg-surface p-5 text-center">
              <Illustration label={label}>
                <Component />
              </Illustration>
              <span className="font-display text-lg">{label}</span>
              <span className="font-ui text-xs text-ink-3">{use} · {id}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto mt-12 max-w-5xl" aria-labelledby="titre-motifs">
        <Kicker>src/illustrations/motifs.tsx</Kicker>
        <h2 id="titre-motifs" className="mt-2 font-display text-3xl">Motifs de fond</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MOTIFS.map(({ id, label, use, Component }) => (
            <li key={id} className="grid justify-items-center gap-2 rounded-2xl border border-rule bg-surface p-5 text-center">
              <BackgroundMotif className="w-full max-w-[240px]" style={faded ? undefined : { opacity: 1 }}>
                <Component />
              </BackgroundMotif>
              <span className="font-display text-lg">{label}</span>
              <span className="font-ui text-xs text-ink-3">{use} · {id}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
