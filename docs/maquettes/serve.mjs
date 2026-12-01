// Petit serveur local sans dépendance.
// - Maquettes : node docs/maquettes/serve.mjs → http://localhost:4319/phase0-identite.html
// - Version construite de l'app : node docs/maquettes/serve.mjs dist-atelier 4320
//   (toute adresse inconnue renvoie index.html, comme sur Vercel)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, "..", "..");
const rootArg = process.argv[2];
const root = rootArg ? resolve(appRoot, rootArg) : here;
const port = Number(process.env.PORT ?? process.argv[3] ?? 4319);
const spa = Boolean(rootArg);
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".woff2": "font/woff2", ".woff": "font/woff", ".jpg": "image/jpeg", ".png": "image/png",
  ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json",
  ".ico": "image/x-icon",
};

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(root, path || (spa ? "index.html" : "phase0-identite.html"));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    if (spa && !extname(file)) {
      const body = await readFile(join(root, "index.html"));
      return res.writeHead(200, { "Content-Type": types[".html"] }).end(body);
    }
    res.writeHead(404).end("Introuvable");
  }
}).listen(port, () => console.log(`Serveur : http://localhost:${port}/`));
