import { describe, expect, it } from "vitest";
import { compactVolumes, daysSince, haveIt, isLoanOverdue, loanLabel, loanReminderLabel } from "./shelfChecks";

const now = new Date("2026-12-01T12:00:00Z");

describe("prêts", () => {
  it("respecte le délai de rappel choisi au moment du prêt", () => {
    const since = "2026-11-19T12:00:00Z"; // il y a 12 jours
    expect(isLoanOverdue({ to: "Julie", since, remindDays: 14 }, now)).toBe(false);
    expect(isLoanOverdue({ to: "Julie", since, remindDays: 7 }, now)).toBe(true);
    expect(isLoanOverdue({ to: "Julie", since, remindDays: null }, now)).toBe(false);
    expect(isLoanOverdue({ to: "Julie", since }, now)).toBe(false); // 30 jours par défaut
    expect(loanReminderLabel({ to: "Julie", since, remindDays: 14 }, now)).toBe("Rappel dans 2 jours");
    expect(loanReminderLabel({ to: "Julie", since, remindDays: 7 }, now)).toBe("Rappel dépassé de 5 jours");
    expect(loanReminderLabel({ to: "Julie", since, remindDays: null }, now)).toBe("Sans rappel");
  });

  it("compte les jours et formule le rappel", () => {
    expect(daysSince("2026-11-19T12:00:00Z", now)).toBe(12);
    expect(loanLabel({ to: "Julie", since: "2026-12-01T08:00:00Z" }, now)).toBe("Prêté à Julie aujourd'hui");
    expect(loanLabel({ to: "Julie", since: "2026-11-30T08:00:00Z" }, now)).toBe("Prêté à Julie depuis hier");
    expect(loanLabel({ to: "Julie", since: "2026-11-19T12:00:00Z" }, now)).toBe("Prêté à Julie depuis 12 jours");
  });

  it("signale un prêt de plus de 30 jours", () => {
    expect(isLoanOverdue({ to: "Paul", since: "2026-10-20T12:00:00Z" }, now)).toBe(true);
    expect(isLoanOverdue({ to: "Paul", since: "2026-11-20T12:00:00Z" }, now)).toBe(false);
    expect(isLoanOverdue(undefined, now)).toBe(false);
  });
});

describe("« Je l'ai déjà ? »", () => {
  const collection = [
    { isbn: "a", title: "One Piece", series: "One Piece", volume: "1" },
    { isbn: "b", title: "One Piece", series: "One Piece", volume: "2" },
    { isbn: "c", title: "One Piece", series: "ONE PIECE", volume: "4" },
    { isbn: "d", title: "Dune" },
  ];

  it("répond oui quand l'ISBN est dans la collection", () => {
    expect(haveIt("d", collection)).toEqual({ kind: "owned", book: collection[3] });
  });

  it("repère une série commencée et les tomes manquants avant celui-ci", () => {
    const answer = haveIt("z", collection, { series: "One Piece", volume: "6" });
    expect(answer).toEqual({ kind: "series", series: "One Piece", ownedVolumes: ["1", "2", "4"], missingBefore: [3, 5] });
  });

  it("répond non sinon", () => {
    expect(haveIt("z", collection, { series: "Naruto", volume: "1" })).toEqual({ kind: "missing" });
    expect(haveIt("z", collection)).toEqual({ kind: "missing" });
  });

  it("résume les tomes en plages lisibles", () => {
    expect(compactVolumes(["1", "2", "3", "5", "7", "8"])).toBe("1 à 3, 5, 7, 8");
  });
});
