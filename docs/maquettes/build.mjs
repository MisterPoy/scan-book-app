// Assemble une maquette autonome : intègre polices et couvertures de assets/
// dans la page, pour qu'elle s'ouvre partout sans connexion.
// Usage (depuis la racine du projet) : node docs/maquettes/build.mjs phase0-identite
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? "phase0-identite";
const toDataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString("base64")}`;

let html = readFileSync(join(here, `${name}.src.html`), "utf8");

// Réutilise les styles et les pictogrammes d'une autre maquette :
// @@STYLE:phase0-identite@@ et @@SPRITE:phase0-identite@@
html = html.replace(/@@(STYLE|SPRITE):([\w-]+)@@/g, (_, kind, source) => {
  const other = readFileSync(join(here, `${source}.src.html`), "utf8");
  const match = kind === "STYLE"
    ? other.match(/<style>([\s\S]*?)<\/style>/)
    : other.match(/<svg width="0" height="0"[\s\S]*?\n<\/svg>/);
  if (!match) throw new Error(`${kind} introuvable dans ${source}`);
  return kind === "STYLE" ? match[1] : match[0];
});

html = html.replace(/@@FONT:([\w-]+)@@/g, (_, font) =>
  toDataUri(join(here, "assets", "fonts", `${font}.woff2`), "font/woff2"));

// Image quelconque, chemin relatif à ce dossier : @@IMG:../../public/KodeksLogo.png@@
html = html.replace(/@@IMG:([^@]+)@@/g, (_, path) =>
  toDataUri(join(here, path), path.endsWith(".png") ? "image/png" : "image/jpeg"));

const coversDir = join(here, "assets", "covers");
const covers = Object.fromEntries(
  readdirSync(coversDir)
    .filter((file) => file.endsWith(".jpg"))
    .map((file) => [basename(file, ".jpg"), toDataUri(join(coversDir, file), "image/jpeg")]),
);
html = html.replace("/*@@COVERS@@*/{}", JSON.stringify(covers));

writeFileSync(join(here, `${name}.html`), html);
console.log(`${name}.html : ${Math.round(html.length / 1024)} Ko`);
