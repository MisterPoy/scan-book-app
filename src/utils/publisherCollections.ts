/**
 * Collections d'éditeur (« Folio junior », « Pocket. Science-fiction »,
 * « Ailleurs et demain »…) que les notices de catalogue présentent parfois
 * comme une série, avec leur numéro dans la collection : « Le Petit Prince »
 * deviendrait le tome 899 de « Folio junior ». Elles ne sont jamais une série.
 *
 * Module sans dépendance : partagé par le serveur (notices BnF) et la collection.
 */
const PUBLISHER_COLLECTION = new RegExp(
  [
    String.raw`\bfolio\b`,
    String.raw`\bpocket\b`,
    String.raw`\bj ?ai lu\b`,
    String.raw`\blivre de poche\b`,
    String.raw`\bpoche\b`,
    String.raw`\bbabel\b`,
    String.raw`^points\b`,
    String.raw`\b10 ?18\b`,
    String.raw`\blibrio\b`,
    String.raw`\bbibliotheque\b`,
    String.raw`\bcollection\b`,
    String.raw`\bclassiques?\b`,
    String.raw`\bjunior\b`,
    String.raw`\bjeunesse\b`,
    String.raw`\bpresence du futur\b`,
    String.raw`\bailleurs (et )?demain\b`,
    String.raw`\blunes d encre\b`,
    String.raw`\brendez vous ailleurs\b`,
    String.raw`\bexofictions\b`,
    String.raw`\bnouveaux millenaires\b`,
    String.raw`\bscience fiction\b`,
    String.raw`\bserie noire\b`,
    String.raw`\bque sais je\b`,
  ].join("|"),
);

export function isPublisherCollection(name: string | undefined): boolean {
  if (!name) return false;
  const text = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return PUBLISHER_COLLECTION.test(text);
}
