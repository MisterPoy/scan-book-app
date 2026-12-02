// Génère les icônes de Kodeks (logo validé le 01/12/2026) à partir du dessin vectoriel.
// Usage : node scripts/generate-icons.mjs   (Chromium de Playwright requis :
// npx playwright install chromium)
import { chromium } from "@playwright/test";
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";

const INK = "#121110";
const PAPER = "#f3f0e8";
const RED = "#c2331a";

const picto = (books, cut) => `
  <g fill="${books}">
    <rect x="58" y="92" width="72" height="266" rx="12"/>
    <rect x="150" y="44" width="82" height="314" rx="12"/>
    <rect x="289" y="82" width="72" height="266" rx="12" transform="rotate(-14 325 215)"/>
    <rect x="18" y="372" width="404" height="28" rx="14"/>
    <g fill="${cut}">
      <rect x="65" y="150" width="58" height="10" rx="5"/>
      <rect x="65" y="308" width="58" height="10" rx="5"/>
      <rect x="158" y="86" width="66" height="10" rx="5"/>
      <rect x="158" y="112" width="66" height="10" rx="5"/>
      <rect x="166" y="278" width="50" height="28" rx="9"/>
      <g transform="rotate(-14 325 215)">
        <rect x="297" y="116" width="56" height="10" rx="5"/>
        <rect x="297" y="140" width="56" height="10" rx="5"/>
        <rect x="302" y="294" width="46" height="28" rx="9"/>
      </g>
    </g>
  </g>`;

// Carré arrondi, pour les onglets et les icônes « any ».
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="21" fill="${INK}"/>
  <svg x="12" y="11.6" width="76" height="76" viewBox="0 0 440 440">${picto(PAPER, INK)}</svg>
  <path d="M77.5 0h8.5v20l-4.25-4L77.5 20z" fill="${RED}"/>
</svg>`;

// Pleine page pour les icônes « maskable » : le système découpe lui-même la
// forme ; tout le dessin reste dans la zone sûre (80 % centraux).
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${INK}"/>
  <svg x="22" y="21.5" width="56" height="56" viewBox="0 0 440 440">${picto(PAPER, INK)}</svg>
  <path d="M66 0h7v27l-3.5-3.2L66 27z" fill="${RED}"/>
</svg>`;

// Icône Apple : fond plein (iOS arrondit lui-même), même composition que « any ».
const appleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" fill="${INK}"/>
  <svg x="14" y="14" width="72" height="72" viewBox="0 0 440 440">${picto(PAPER, INK)}</svg>
  <path d="M74 0h8v18l-4-3.8L74 18z" fill="${RED}"/>
</svg>`;

writeFileSync("public/logo.svg", logoSvg);
writeFileSync("public/favicon.svg", logoSvg);

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(svg, size, file, transparent = true) {
  await page.setViewportSize({ width: 600, height: 600 });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
}

for (const size of [72, 96, 128, 144, 152, 192, 384, 512]) {
  await render(logoSvg, size, `public/icons/icon-${size}x${size}.png`);
}
for (const size of [192, 512]) {
  await render(maskableSvg, size, `public/icons/icon-maskable-${size}x${size}.png`, false);
}
await render(appleSvg, 180, "public/apple-touch-icon.png", false);
await render(logoSvg, 512, "public/KodeksLogo.png");
// favicon.ico (demandé par défaut par les navigateurs) : images PNG 16, 32 et 48 px dans un conteneur ICO.
const icoImages = [];
for (const size of [16, 32, 48]) {
  await render(logoSvg, size, `scripts/.ico-${size}.png`);
  icoImages.push({ size, data: readFileSync(`scripts/.ico-${size}.png`) });
  unlinkSync(`scripts/.ico-${size}.png`);
}
const header = Buffer.alloc(6 + 16 * icoImages.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoImages.length, 4);
let offset = header.length;
icoImages.forEach(({ size, data }, index) => {
  const entry = 6 + 16 * index;
  header.writeUInt8(size, entry);
  header.writeUInt8(size, entry + 1);
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(data.length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += data.length;
});
writeFileSync("public/favicon.ico", Buffer.concat([header, ...icoImages.map((image) => image.data)]));

// Image d'aperçu des partages (Open Graph, 1200 × 630) : logo, nom, promesse.
const font = (file) => readFileSync(file).toString("base64");
const gloock = font("node_modules/@fontsource/gloock/files/gloock-latin-400-normal.woff2");
const albert = font("node_modules/@fontsource-variable/albert-sans/files/albert-sans-latin-wght-normal.woff2");
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html><head><style>
  @font-face { font-family: Gloock; src: url(data:font/woff2;base64,${gloock}) format("woff2"); }
  @font-face { font-family: Albert; src: url(data:font/woff2;base64,${albert}) format("woff2"); font-weight: 100 900; }
  body { margin: 0; width: 1200px; height: 630px; background: ${PAPER}; color: ${INK};
    display: flex; align-items: center; gap: 72px; padding: 0 110px; box-sizing: border-box; }
  h1 { font: 400 150px/0.95 Gloock, serif; margin: 0; letter-spacing: -0.02em; }
  p { font: 500 38px/1.3 Albert, sans-serif; margin: 26px 0 0; color: #4a4640; max-width: 640px; }
</style></head><body>
  ${logoSvg.replace("<svg ", '<svg width="250" height="250" ')}
  <div><h1>Kodeks</h1><p>Votre bibliothèque personnelle. Gratuite, sans publicité.</p></div>
</body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og-image.png", clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
console.log("Icônes générées dans public/ et public/icons/");
