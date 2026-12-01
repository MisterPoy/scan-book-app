/**
 * Une seule barre de recherche : si la saisie est un ISBN (avec ou sans
 * tirets ni espaces), on cherche par ISBN, sinon par titre ou auteur.
 */
export function detectIsbn(query: string): string | null {
  const compact = query.trim().replace(/[\s-]/g, "").toUpperCase();
  if (/^97[89]\d{10}$/.test(compact)) return compact;
  if (/^\d{9}[\dX]$/.test(compact) && isValidIsbn10(compact)) return compact;
  return null;
}

function isValidIsbn10(isbn: string): boolean {
  let sum = 0;
  for (let index = 0; index < 10; index += 1) {
    const char = isbn[index];
    const value = char === "X" ? 10 : Number(char);
    sum += value * (10 - index);
  }
  return sum % 11 === 0;
}

const LANGUAGES: Record<string, string> = {
  fr: "Français", fre: "Français", fra: "Français",
  en: "Anglais", eng: "Anglais",
  es: "Espagnol", spa: "Espagnol",
  de: "Allemand", ger: "Allemand", deu: "Allemand",
  it: "Italien", ita: "Italien",
  ja: "Japonais", jpn: "Japonais",
  ko: "Coréen", kor: "Coréen",
  zh: "Chinois", chi: "Chinois", zho: "Chinois",
  pt: "Portugais", por: "Portugais",
  nl: "Néerlandais", dut: "Néerlandais", nld: "Néerlandais",
  ar: "Arabe", ara: "Arabe",
  ru: "Russe", rus: "Russe",
  la: "Latin", lat: "Latin",
};

/** « fre », « FR », « fr-FR » → « Français » ; code inconnu → en capitales. */
export function languageLabel(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const key = code.trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGES[key] ?? code.toUpperCase();
}

/** « 9782266320481 » → « 978-2-266-32048-1 » n'est pas fiable sans table des
 * groupes ; on affiche l'ISBN par blocs lisibles sans prétendre au découpage officiel. */
export function readableIsbn(isbn: string | undefined): string | undefined {
  if (!isbn) return undefined;
  if (/^\d{13}$/.test(isbn)) return `${isbn.slice(0, 3)} ${isbn.slice(3, 6)} ${isbn.slice(6, 9)} ${isbn.slice(9)}`;
  return isbn;
}

/** Année seule pour les listes (« 2021-03-04 » → « 2021 »). */
export function yearOf(date: string | undefined): string | undefined {
  return date?.match(/\d{4}/)?.[0];
}
