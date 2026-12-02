import { useEffect, useMemo, useState } from "react";
import Button, { Spinner } from "./ui/Button";
import { Kicker, Notice } from "./ui/Display";
import { BackIcon, DownloadIcon } from "./ui/icons";
import { listShelfScanLogs } from "../services/shelfScanLogs";
import {
  DEFAULT_SHELF_PRICES,
  photoTokens,
  shelfLogsToCsv,
  shelfPhotoOriginLabels,
  summarizeShelfLogs,
  tokensCostUsd,
  type ShelfScanLog,
  type ShelfScanPrices,
} from "../utils/shelfScanLog";

const PRICES_STORAGE_KEY = "kodeks_shelf_scan_prices";
const OPENAI_PRICING_URL = "https://developers.openai.com/api/docs/pricing";

function readStoredPrices(): ShelfScanPrices {
  try {
    const stored = JSON.parse(localStorage.getItem(PRICES_STORAGE_KEY) || "null") as Partial<ShelfScanPrices> | null;
    if (!stored) return DEFAULT_SHELF_PRICES;
    return {
      input: Number.isFinite(stored.input) ? Number(stored.input) : DEFAULT_SHELF_PRICES.input,
      cachedInput: Number.isFinite(stored.cachedInput) ? Number(stored.cachedInput) : DEFAULT_SHELF_PRICES.cachedInput,
      output: Number.isFinite(stored.output) ? Number(stored.output) : DEFAULT_SHELF_PRICES.output,
    };
  } catch {
    return DEFAULT_SHELF_PRICES;
  }
}

function formatUsd(value: number): string {
  const digits = value < 0.01 ? 4 : value < 1 ? 3 : 2;
  return value.toLocaleString("fr-FR", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatNumber(value: number): string {
  return value.toLocaleString("fr-FR");
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

function download(content: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PriceField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1 font-ui text-xs font-semibold text-ink-2">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step={0.01}
        value={value}
        onChange={(event) => {
          const next = Number.parseFloat(event.target.value);
          onChange(Number.isFinite(next) && next >= 0 ? next : 0);
        }}
        className="k-ui min-h-11 w-full rounded-[10px] border border-rule bg-paper px-3 font-ui text-sm font-normal text-ink focus-visible:border-ink focus-visible:outline-none"
      />
    </label>
  );
}

/** Journal des analyses d'étagère : coût, durée et précision, avec export. */
export default function ShelfScanLogPanel({ onBack }: { onBack: () => void }) {
  const [logs, setLogs] = useState<ShelfScanLog[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prices, setPrices] = useState<ShelfScanPrices>(readStoredPrices);

  useEffect(() => {
    let cancelled = false;
    listShelfScanLogs()
      .then((items) => {
        if (!cancelled) setLogs(items);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const code = (error as { code?: string } | null)?.code;
        setLoadError(
          code === "permission-denied"
            ? "Le journal n'est pas encore autorisé : la règle Firestore « shelfScanLogs » doit être publiée."
            : "Le journal des analyses n'a pas pu être chargé.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updatePrices = (update: Partial<ShelfScanPrices>) => {
    setPrices((current) => {
      const next = { ...current, ...update };
      try {
        localStorage.setItem(PRICES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Tarif non mémorisé : sans conséquence.
      }
      return next;
    });
  };

  const summary = useMemo(() => (logs ? summarizeShelfLogs(logs, prices) : null), [logs, prices]);
  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-6 pb-10">
      <div>
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack}>
          Revenir à l'import
        </Button>
      </div>

      <p className="max-w-2xl font-text text-[15.5px] leading-relaxed text-ink-2">
        Chaque analyse d'étagère est enregistrée ici : jetons consommés, coût estimé, durée, et ce que vous avez gardé ou
        corrigé. De quoi mesurer le coût réel par photo et la précision.
      </p>

      {loadError && <Notice tone="error">{loadError}</Notice>}

      {!logs && !loadError && (
        <div className="flex items-center gap-3 font-ui text-sm text-ink-2" role="status">
          <Spinner />
          Chargement du journal…
        </div>
      )}

      {summary && logs && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Analyses", formatNumber(summary.analyses)],
              ["Photos", formatNumber(summary.photos)],
              ["Coût total", formatUsd(summary.costUsd)],
              ["Coût par photo", summary.photos > 0 ? formatUsd(summary.costPerPhotoUsd) : "—"],
              ["Jetons par photo", summary.photos > 0 ? formatNumber(summary.tokensPerPhoto) : "—"],
              ["Durée par photo", summary.photos > 0 ? `${summary.secondsPerPhoto.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s` : "—"],
              ["Dos lus", formatNumber(summary.detected)],
              [
                "Gardés tels quels",
                summary.accuracy !== undefined ? `${Math.round(summary.accuracy * 100)} %` : "—",
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[14px] border border-rule bg-surface p-3">
                <dt>
                  <Kicker>{label}</Kicker>
                </dt>
                <dd className="mt-1.5 font-text text-[1.35rem] font-medium leading-none tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <section className="grid gap-3 rounded-[14px] border border-rule bg-surface p-4" aria-label="Tarif utilisé">
            <Kicker>Tarif utilisé, en dollars par million de jetons</Kicker>
            <div className="grid grid-cols-3 gap-3">
              <PriceField label="Entrée" value={prices.input} onChange={(input) => updatePrices({ input })} />
              <PriceField label="Entrée en cache" value={prices.cachedInput} onChange={(cachedInput) => updatePrices({ cachedInput })} />
              <PriceField label="Sortie" value={prices.output} onChange={(output) => updatePrices({ output })} />
            </div>
            <p className="font-ui text-xs leading-relaxed text-ink-3">
              Valeurs par défaut relevées le 02/12/2026 pour gpt-6-luna sur des comparateurs : vérifiez-les sur la{" "}
              <a href={OPENAI_PRICING_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink">
                page des tarifs OpenAI
              </a>
              . Le montant réel débité se lit dans le tableau Usage d'OpenAI.
            </p>
            <Button
              variant="link"
              size="sm"
              className="justify-self-start"
              onClick={() => updatePrices(DEFAULT_SHELF_PRICES)}
            >
              Revenir au tarif par défaut
            </Button>
          </section>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<DownloadIcon />}
              disabled={logs.length === 0}
              onClick={() => download(shelfLogsToCsv(logs, prices), `kodeks-analyses-${stamp}.csv`, "text/csv;charset=utf-8")}
            >
              Exporter en tableur (CSV)
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<DownloadIcon />}
              disabled={logs.length === 0}
              onClick={() =>
                download(JSON.stringify({ prices, logs }, null, 2), `kodeks-analyses-${stamp}.json`, "application/json")
              }
            >
              Exporter tout (JSON, avec vignettes)
            </Button>
          </div>

          {logs.length === 0 ? (
            <p className="font-text text-[15px] text-ink-2">
              Aucune analyse enregistrée pour l'instant. La prochaine photo analysée apparaîtra ici.
            </p>
          ) : (
            <ul className="grid gap-3">
              {logs.map((log) => (
                <li key={log.id} className="grid gap-3 rounded-[14px] border border-rule bg-surface p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-ui text-[15px] font-semibold text-ink">{formatDate(log.createdAtIso)}</p>
                    <p className="font-ui text-xs text-ink-3">
                      {log.model || "modèle inconnu"} · {formatUsd(tokensCostUsd(log.totals, prices))} ·{" "}
                      {formatSeconds(log.totalDurationMs)} au total
                      {log.catalogDurationMs !== undefined ? ` (catalogues ${formatSeconds(log.catalogDurationMs)})` : ""}
                    </p>
                  </div>
                  {log.error && (
                    <p className="font-ui text-xs text-ink-2">Analyse interrompue : {log.error}</p>
                  )}
                  <ul className="grid gap-2">
                    {log.photos.map((photo) => {
                      const tokens = photoTokens(photo);
                      return (
                        <li key={photo.index} className="grid grid-cols-[72px_1fr] gap-3">
                          {photo.thumbnail ? (
                            <img
                              src={photo.thumbnail}
                              alt={`Photo ${photo.index + 1}`}
                              className="aspect-[4/3] w-[72px] rounded-md object-cover"
                            />
                          ) : (
                            <span className="aspect-[4/3] w-[72px] rounded-md bg-ink/[0.06]" aria-hidden="true" />
                          )}
                          <div className="min-w-0 font-ui text-xs leading-relaxed text-ink-2">
                            <p className="font-semibold text-ink">
                              Photo {photo.index + 1}
                              {photo.origin ? ` · ${shelfPhotoOriginLabels[photo.origin]}` : ""}
                            </p>
                            <p>
                              {photo.sourceWidth && photo.sourceHeight ? `${photo.sourceWidth} × ${photo.sourceHeight} → ` : ""}
                              {photo.width} × {photo.height} · {Math.round(photo.encodedBytes / 1024)} Ko
                              {photo.sharpness !== undefined ? ` · netteté ${Math.round(photo.sharpness)}` : ""}
                            </p>
                            {photo.error ? (
                              <p>Échec : {photo.error}</p>
                            ) : (
                              <>
                                <p>
                                  {formatNumber(tokens.inputTokens)} jetons envoyés · {formatNumber(tokens.outputTokens)} reçus
                                  {tokens.reasoningTokens > 0 ? ` (dont ${formatNumber(tokens.reasoningTokens)} de réflexion)` : ""} ·{" "}
                                  {formatUsd(tokensCostUsd(tokens, prices))} · {formatSeconds(tokens.durationMs)}
                                </p>
                                <p>
                                  {photo.detected} dos lus · {photo.uncertain} incertains · {photo.unreadable} illisibles
                                  {photo.closeupPass ? ` · ${photo.closeupPass.rereadCount} relus en gros plan` : ""}
                                </p>
                                {photo.outcome && (
                                  <p>
                                    Gardés tels quels {photo.outcome.keptAsProposed} · corrigés {photo.outcome.corrected} · écartés{" "}
                                    {photo.outcome.rejected} · non trouvés {photo.outcome.unresolved} · déjà présents{" "}
                                    {photo.outcome.duplicates}
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {!log.outcome && !log.error && (
                    <p className="font-ui text-xs text-ink-3">Aucun livre ajouté depuis cette analyse.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
