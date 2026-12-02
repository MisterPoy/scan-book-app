import type { jsPDF as JsPdf } from "jspdf";
import { seriesInfo } from "./collectionView";
import { simplifyStatus } from "./readingStatus";
import type { ReadingStatus } from "../components/BookMetadata";

/** Champs d'un livre utiles à l'export PDF. */
export interface PdfBook {
  isbn?: string;
  title: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  genre?: string;
  categories?: string[];
  readingStatus?: ReadingStatus;
  isRead?: boolean;
  bookType?: string;
  libraries?: string[];
  addedAt?: string;
  personalNote?: string;
  notes?: string;
  series?: string;
  volume?: string;
}

const PUNCTUATION: Record<string, string> = {
  "\u0153": "oe", "\u0152": "OE", "\u2018": "'", "\u2019": "'", "\u201C": '"', "\u201D": '"', "\u2013": "-", "\u2014": "-", "\u2026": "...", "\u00A0": " ", "\u202F": " ",
};

/**
 * Texte sûr pour la police intégrée du PDF (alphabet latin courant) : un
 * seul caractère inconnu (ex. « ō » de « Ōima ») faisait espacer toute la
 * cellule lettre par lettre. Chaque caractère est ramené au plus proche ;
 * `max` coupe proprement les textes trop longs.
 */
export function pdfText(value?: string | number | null, max = 0): string {
  if (value === undefined || value === null || value === "") return "-";
  let text = "";
  for (const char of String(value)) {
    if (PUNCTUATION[char]) text += PUNCTUATION[char];
    else if (char.charCodeAt(0) <= 0xff) text += char;
    else {
      const plain = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (plain && plain.charCodeAt(0) <= 0xff) text += plain;
    }
  }
  text = text.replace(/\s+/g, " ").trim();
  if (max && text.length > max) text = `${text.slice(0, max - 3).trimEnd()}...`;
  return text || "-";
}

interface CollectionPdfOptions {
  jsPDF: new (options: { orientation: "landscape"; unit: "mm"; format: "a4" }) => JsPdf;
  autoTable: (doc: JsPdf, options: Record<string, unknown>) => void;
  books: PdfBook[];
  libraries: Array<{ id: string; name: string }>;
  libraryName?: string | null;
  /** Logo déjà chargé (image), ou rien. */
  logo?: HTMLImageElement | string | null;
  now?: Date;
}

/** Construit le PDF de la collection (ou d'une bibliothèque). */
export function createCollectionPdf({ jsPDF, autoTable, books: booksToExport, libraries: userLibraries, libraryName, logo, now = new Date() }: CollectionPdfOptions): JsPdf {
  // Document A4 paysage, aux couleurs de Kodeks (encre, papier, filet rouge).
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const INK: [number, number, number] = [18, 17, 16];
  const INK_2: [number, number, number] = [74, 70, 64];
  const INK_3: [number, number, number] = [105, 100, 91];
  const PAPER: [number, number, number] = [243, 240, 232];
  const ACCENT: [number, number, number] = [194, 51, 26];

  const formatDate = (dateString?: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString;
    return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
  };
  const exportDateStr = formatDate(now.toISOString());

  const statusOf = (book: PdfBook) => simplifyStatus(book.readingStatus, book.isRead);
  const STATUS_LABELS: Record<string, string> = { a_lire: "À lire", en_cours: "En cours", lu: "Lu", abandonne: "Abandonné" };
  const TYPE_LABELS: Record<string, string> = { physique: "Papier", numerique: "Numérique", audio: "Audio" };
  const counts = booksToExport.reduce<Record<string, number>>((acc, book) => {
    const status = statusOf(book);
    acc[status] = (acc[status] ?? 0) + 1;
    return acc;
  }, {});

  // Logo
  if (logo) {
    try {
      doc.addImage(logo, "PNG", 14, 11, 20, 20);
    } catch (error) {
      console.error("Erreur lors de l'ajout du logo:", error);
    }
  }

  // En-tête
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...INK);
  doc.text(pdfText(libraryName ? `Kodeks - ${libraryName}` : "Kodeks - Ma collection"), 39, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...INK_3);
  const summary = [
    `${booksToExport.length} livre${booksToExport.length > 1 ? "s" : ""}`,
    ...["lu", "en_cours", "a_lire", "abandonne"]
      .filter((status) => counts[status])
      .map((status) => `${STATUS_LABELS[status]} : ${counts[status]}`),
  ].join("   -   ");
  doc.text(pdfText(summary), 39, 27);
  doc.text(`Exporté le ${exportDateStr}`, 283, 27, { align: "right" });
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.6);
  doc.line(14, 35, 283, 35);

  // Une ligne par livre : le genre plutôt que les mots-clés des catalogues
  // (parfois des dizaines), la note sous le titre.
  const tableData = booksToExport.map((book) => {
    const info = seriesInfo(book);
    const libraryNames = book.libraries
      ?.map((libId) => userLibraries.find((lib) => lib.id === libId)?.name)
      .filter(Boolean)
      .join(", ");
    const note = book.personalNote || book.notes;
    const title = pdfText(book.title, 90);
    return [
      note ? `${title}\nNote : ${pdfText(note, 110)}` : title,
      pdfText(book.authors?.join(", "), 60),
      pdfText(book.publisher, 40),
      pdfText(book.publishedDate?.slice(0, 4)),
      pdfText(book.genre || book.categories?.[0], 28),
      info.series ? pdfText(`${info.series}${info.volume ? ` - T.${info.volume}` : ""}`, 40) : "-",
      pdfText(STATUS_LABELS[statusOf(book)]),
      pdfText(TYPE_LABELS[book.bookType || "physique"]),
      pdfText(libraryNames, 40),
      pdfText(formatDate(book.addedAt)),
      pdfText(book.isbn),
    ];
  });

  autoTable(doc, {
    head: [["Titre", "Auteurs", "Éditeur", "Année", "Genre", "Série", "Statut", "Format", "Bibliothèques", "Ajouté le", "ISBN"]],
    body: tableData,
    startY: 41,
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 },
      overflow: "linebreak",
      valign: "top",
      textColor: INK_2,
      lineColor: [220, 214, 202],
      lineWidth: { bottom: 0.15 },
    },
    headStyles: { fillColor: INK, textColor: PAPER, fontStyle: "bold", halign: "left" },
    alternateRowStyles: { fillColor: [248, 246, 241] },
    columnStyles: {
      0: { cellWidth: 48, textColor: INK, fontStyle: "bold" },
      1: { cellWidth: 32 },
      2: { cellWidth: 26 },
      3: { cellWidth: 14 },
      4: { cellWidth: 22 },
      5: { cellWidth: 28 },
      6: { cellWidth: 16 },
      7: { cellWidth: 16 },
      8: { cellWidth: 25 },
      9: { cellWidth: 18 },
      10: { cellWidth: 24, fontSize: 7.5 },
    },
    margin: { top: 16, left: 14, right: 14, bottom: 16 },
  });

  // Pied de page sur toutes les pages
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(...INK_3);
    const height = doc.internal.pageSize.getHeight();
    doc.text("Kodeks - bibliothèque personnelle", 14, height - 8);
    doc.text(`Page ${page} / ${totalPages}`, doc.internal.pageSize.getWidth() / 2, height - 8, { align: "center" });
    doc.text(`Exporté le ${exportDateStr}`, doc.internal.pageSize.getWidth() - 14, height - 8, { align: "right" });
  }


  return doc;
}
