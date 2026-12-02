/** Prêts et « Je l'ai déjà ? » : règles simples, testées à part. */

export interface Loan {
  /** À qui le livre est prêté. */
  to: string;
  /** Date du prêt (ISO). */
  since: string;
  /** Rappel au bout de n jours ; null = pas de rappel ; absent = 30 jours. */
  remindDays?: number | null;
}

/** Délais proposés au moment du prêt. */
export const LOAN_REMINDER_CHOICES: Array<{ days: number | null; label: string }> = [
  { days: 14, label: "2 semaines" },
  { days: 30, label: "1 mois" },
  { days: 60, label: "2 mois" },
  { days: 90, label: "3 mois" },
  { days: null, label: "Pas de rappel" },
];

/** « Rappel dans 1 mois », « Rappel en retard de 4 jours », « Sans rappel ». */
export function loanReminderLabel(loan: Loan, now: Date = new Date()): string {
  if (loan.remindDays === null) return "Sans rappel";
  const remaining = (loan.remindDays ?? LOAN_REMINDER_DAYS) - daysSince(loan.since, now);
  if (remaining > 1) return `Rappel dans ${remaining} jours`;
  if (remaining === 1) return "Rappel demain";
  if (remaining === 0) return "Rappel aujourd'hui";
  return `Rappel dépassé de ${-remaining} jour${remaining < -1 ? "s" : ""}`;
}

/** Au-delà, le prêt est signalé dans l'app (pas de notification). */
export const LOAN_REMINDER_DAYS = 30;

export function daysSince(iso: string, now: Date = new Date()): number {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - start.getTime()) / 86_400_000));
}

/** « Prêté à Julie aujourd'hui », « … depuis 12 jours ». */
export function loanLabel(loan: Loan, now: Date = new Date()): string {
  const days = daysSince(loan.since, now);
  if (days === 0) return `Prêté à ${loan.to} aujourd'hui`;
  if (days === 1) return `Prêté à ${loan.to} depuis hier`;
  return `Prêté à ${loan.to} depuis ${days} jours`;
}

export function isLoanOverdue(loan: Loan | undefined, now: Date = new Date()): boolean {
  if (!loan || loan.remindDays === null) return false;
  return daysSince(loan.since, now) >= (loan.remindDays ?? LOAN_REMINDER_DAYS);
}

interface OwnedLike {
  isbn: string;
  title: string;
  series?: string;
  volume?: string;
}

export type HaveItAnswer<T extends OwnedLike> =
  | { kind: "owned"; book: T }
  | { kind: "series"; series: string; ownedVolumes: string[]; missingBefore: number[] }
  | { kind: "missing" };

function normalizeSeries(series: string): string {
  return series.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Réponse au scan express : le livre est-il déjà là ? Sinon, la série
 * est-elle commencée, et quels tomes manquent avant celui-ci ?
 */
export function haveIt<T extends OwnedLike>(
  isbn: string,
  collection: T[],
  scanned?: { series?: string; volume?: string },
): HaveItAnswer<T> {
  const owned = collection.find((book) => book.isbn === isbn);
  if (owned) return { kind: "owned", book: owned };
  if (scanned?.series) {
    const key = normalizeSeries(scanned.series);
    const sameSeries = collection.filter((book) => book.series && normalizeSeries(book.series) === key);
    if (sameSeries.length) {
      const volumes = sameSeries
        .map((book) => book.volume)
        .filter((volume): volume is string => Boolean(volume))
        .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0));
      const have = new Set(volumes.map((volume) => Number(volume.match(/\d+/)?.[0])));
      const target = Number(scanned.volume?.match(/\d+/)?.[0] ?? 0);
      const missingBefore: number[] = [];
      for (let number = 1; number < target; number += 1) if (!have.has(number)) missingBefore.push(number);
      return { kind: "series", series: sameSeries[0].series as string, ownedVolumes: volumes, missingBefore };
    }
  }
  return { kind: "missing" };
}

/** « 1 à 3, 5 » pour une liste de tomes. */
export function compactVolumes(volumes: Array<string | number>): string {
  const numbers = [...new Set(volumes.map((volume) => Number(String(volume).match(/\d+/)?.[0])).filter((n) => !Number.isNaN(n)))].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let index = 0; index < numbers.length; index += 1) {
    const start = numbers[index];
    let end = start;
    while (numbers[index + 1] === end + 1) {
      end += 1;
      index += 1;
    }
    parts.push(end - start >= 2 ? `${start} à ${end}` : end === start ? `${start}` : `${start}, ${end}`);
  }
  return parts.join(", ");
}
